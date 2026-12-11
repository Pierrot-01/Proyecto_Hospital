// Prueba de estrés con usuarios realistas: 1 000 → 2 000 → 3 000 usuarios simultáneos.
//
// Cada usuario virtual (VU) recorre el portal como una persona: abre la portada, consulta la
// disponibilidad de citas y entra a su cuenta (mis datos, mis citas, mis resultados), con tiempo
// de lectura entre pasos (think time). Sin ese tiempo, 3 000 VUs equivaldrían a decenas de miles
// de personas haciendo clic sin parar, que no es un escenario real.
//
// Variables: BASE (URL del portal), CUENTAS ("dni:clave,dni:clave" de pacientes de prueba),
//            PICO (usuarios máximos, por defecto 3000).
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE = __ENV.BASE || 'http://host.docker.internal:8080';
const API = `${BASE}/api/v1`;
const PICO = Number(__ENV.PICO || 3000);
const ESCALON = Math.round(PICO / 3);

const errores = new Rate('errores_funcionales');
const recorrido = new Trend('recorrido_completo_ms', true);
const respuestas5xx = new Counter('respuestas_5xx');

export const options = {
  scenarios: {
    usuarios: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '90s', target: ESCALON }, // sube a 1 000
        { duration: '2m', target: ESCALON },
        { duration: '90s', target: ESCALON * 2 }, // sube a 2 000
        { duration: '2m', target: ESCALON * 2 },
        { duration: '90s', target: PICO }, // sube a 3 000
        { duration: '2m30s', target: PICO },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '20s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<3000'], // meta del proyecto: p95 < 3 s
    errores_funcionales: ['rate<0.01'], // menos de 1 % de errores
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

function hoyMas(dias) {
  const d = new Date(Date.now() + dias * 864e5);
  return d.toISOString().slice(0, 10);
}

// Inicia sesión una vez por cuenta de prueba y comparte las cookies (como pestañas abiertas).
export function setup() {
  const cuentas = (__ENV.CUENTAS || '').split(',').filter(Boolean).map((c) => c.split(':'));
  const sesiones = [];
  for (const [doc, clave] of cuentas) {
    const jar = http.cookieJar();
    const csrf = http.get(`${API}/auth/csrf`).json('csrfToken');
    const r = http.post(`${API}/auth/login`, JSON.stringify({ documentType: 'DNI', documentNumber: doc, password: clave }), {
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    });
    if (r.status === 200) {
      const c = jar.cookiesForURL(API);
      sesiones.push(Object.entries(c).map(([k, v]) => `${k}=${v[0]}`).join('; '));
    }
  }
  if (sesiones.length === 0) throw new Error('No se pudo iniciar sesión con ninguna cuenta de prueba.');
  const contextos = http.get(`${API}/diagnostics/results/contexts`, { headers: { Cookie: sesiones[0] } });
  const especialidades = http.get(`${API}/specialties`, { headers: { Cookie: sesiones[0] } }).json() || [];
  const html = http.get(`${BASE}/`).body || '';
  const asset = (html.match(/\/assets\/[^"']+\.js/) || [])[0] || null;
  return {
    sesiones,
    especialidades: especialidades.filter((e) => e.active).map((e) => e.id).slice(0, 10),
    asset,
    contextosOk: contextos.status === 200,
  };
}

export default function (datos) {
  const inicio = Date.now();
  const cookie = datos.sesiones[(__VU - 1) % datos.sesiones.length];
  const esp = datos.especialidades[(__VU + __ITER) % datos.especialidades.length];
  const auth = { headers: { Cookie: cookie } };
  const ok = (r, nombre) => {
    if (r.status >= 500 || r.status === 0) respuestas5xx.add(1);
    const bien = check(r, { [`${nombre} responde 200`]: (x) => x.status === 200 });
    errores.add(!bien);
  };

  group('1. Portada pública', () => {
    ok(http.get(`${BASE}/`, { headers: { 'Accept-Encoding': 'br, gzip' }, tags: { paso: 'portada' } }), 'portada');
    // Como un navegador real: descarga el JS una sola vez (comprimido) y luego lo toma de su caché,
    // porque el servidor lo marca «immutable» por un año.
    if (datos.asset && __ITER === 0) {
      ok(http.get(`${BASE}${datos.asset}`, { headers: { 'Accept-Encoding': 'br, gzip' }, tags: { paso: 'estaticos' } }), 'estáticos');
    }
  });
  sleep(3 + Math.random() * 4); // lee la portada

  group('2. Consulta de disponibilidad', () => {
    ok(http.get(`${API}/availability?specialtyId=${esp}&dateFrom=${hoyMas(1)}&dateTo=${hoyMas(7)}`, { tags: { paso: 'disponibilidad' } }), 'disponibilidad');
  });
  sleep(3 + Math.random() * 4); // revisa horarios

  group('3. Área del paciente', () => {
    ok(http.get(`${API}/auth/me`, Object.assign({ tags: { paso: 'mis-datos' } }, auth)), 'mis datos');
    ok(http.get(`${API}/appointments`, Object.assign({ tags: { paso: 'mis-citas' } }, auth)), 'mis citas');
    ok(http.get(`${API}/diagnostics/results/contexts`, Object.assign({ tags: { paso: 'mis-resultados' } }, auth)), 'mis resultados');
  });
  recorrido.add(Date.now() - inicio);
  sleep(5 + Math.random() * 5); // lee sus resultados antes de volver a empezar
}
