import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const API = process.env.LOAD_API_BASE || 'http://localhost:3010/api/v1';
const MAILHOG = 'http://localhost:8025/api/v2/messages';
const LOAD_PASS = 'LoadTest#2026!';
const ADMIN_DOC = '00000000';
const ADMIN_PASS = 'CambiarEstaClave123';
const PG_USER = 'hhrh_admin';
const PG_DB = 'hhrh_load';

class Client {
  constructor() {
    this.cookies = new Map();
  }
  get cookieHeader() {
    return Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
  }
  capture(res) {
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) {
      const [pair] = c.split(';');
      const idx = pair.indexOf('=');
      if (idx > 0) this.cookies.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
    }
  }
  async req(p, { method = 'GET', body, csrf = false } = {}) {
    const headers = {};
    if (this.cookieHeader) headers.cookie = this.cookieHeader;
    if (csrf) {
      const cr = await fetch(`${API}/auth/csrf`, { headers });
      this.capture(cr);
      const cd = await cr.json();
      headers['x-csrf-token'] = cd.csrfToken;
      if (this.cookieHeader) headers.cookie = this.cookieHeader;
    }
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${API}${p}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    this.capture(res);
    const txt = await res.text();
    let data = txt;
    try { data = JSON.parse(txt); } catch {}
    return { status: res.status, ok: res.ok, data };
  }
  async login(documentNumber, password) {
    const r = await this.req('/auth/login', {
      method: 'POST',
      csrf: true,
      body: { documentType: 'DNI', documentNumber, password },
    });
    if (!r.ok) throw new Error(`Login ${documentNumber}: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  }
}

async function waitMailToken(email) {
  for (let i = 0; i < 25; i++) {
    const r = await fetch(`${MAILHOG}?limit=50`);
    const j = await r.json();
    for (const m of j.items || []) {
      const to = (m.To || []).map((t) => `${t.Mailbox}@${t.Domain}`).join(',');
      if (to.toLowerCase().includes(email.toLowerCase())) {
        const body = (m.Content?.Body || '').replace(/=\r?\n/g, '').replace(/=3D/g, '=');
        const match = body.match(/token=([A-Za-z0-9._-]+)/);
        if (match) return match[1];
      }
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error(`No reset token in MailHog for ${email}`);
}

function psql(sql) {
  return execSync(`docker exec -i hhrh-postgres psql -U ${PG_USER} -d ${PG_DB} -tAc "${sql.replace(/"/g, '\\"')}"`, {
    encoding: 'utf8',
  }).trim();
}

async function main() {
  const admin = new Client();
  await admin.login(ADMIN_DOC, ADMIN_PASS);

  const usersList = (await admin.req('/users?page=1&pageSize=100')).data?.items || [];
  const byDoc = new Map(usersList.map((u) => [u.documentNumber, u]));

  async function ensureUser(doc, firstName, lastName, email, roleCode) {
    let u = byDoc.get(doc);
    if (!u) {
      const r = await admin.req('/users', {
        method: 'POST',
        csrf: true,
        body: { documentType: 'DNI', documentNumber: doc, firstName, lastName, email, roles: [roleCode] },
      });
      if (!r.ok) throw new Error(`Create user ${doc}: ${r.status} ${JSON.stringify(r.data)}`);
      u = r.data;
      byDoc.set(doc, u);
      const pr = await admin.req(`/users/${u.id}`, {
        method: 'PATCH',
        csrf: true,
        body: { status: 'ACTIVO' },
      });
      if (!pr.ok) throw new Error(`Activate ${doc}: ${pr.status}`);
      const token = await waitMailToken(email);
      const anon = new Client();
      const rr = await anon.req('/auth/password/reset', {
        method: 'POST',
        csrf: true,
        body: { token, newPassword: LOAD_PASS },
      });
      if (!rr.ok) throw new Error(`Reset ${doc}: ${rr.status} ${JSON.stringify(rr.data)}`);
      console.log(`+ Created load user ${doc} (${roleCode})`);
    }
    return u;
  }

  // 3 synthetic doctors
  const docUsers = [
    { doc: '88000001', fn: 'Dr. LoadUno', ln: 'Sintetico', email: 'load.doc1@hhrh.local', specCode: 'LOAD_MED', specName: 'Medicina Interna LOAD', cmp: 'CMP-LOAD-001', cons: 'Consultorio LOAD-1' },
    { doc: '88000002', fn: 'Dra. LoadDos', ln: 'Sintetico', email: 'load.doc2@hhrh.local', specCode: 'LOAD_PED', specName: 'Pediatria LOAD', cmp: 'CMP-LOAD-002', cons: 'Consultorio LOAD-2' },
    { doc: '88000003', fn: 'Dr. LoadTres', ln: 'Sintetico', email: 'load.doc3@hhrh.local', specCode: 'LOAD_CARD', specName: 'Cardiologia LOAD', cmp: 'CMP-LOAD-003', cons: 'Consultorio LOAD-3' },
  ];

  const existingSpecs = (await admin.req('/specialties')).data?.items || [];
  const specsByCode = new Map(existingSpecs.map((s) => [s.code, s]));
  const existingDocs = (await admin.req('/doctors')).data?.items || [];
  const docsByCmp = new Map(existingDocs.map((d) => [d.cmpNumber, d]));
  const existingSch = (await admin.req('/admin/schedules')).data?.items || [];

  const doctorsOut = [];
  for (const d of docUsers) {
    const u = await ensureUser(d.doc, d.fn, d.ln, d.email, 'MEDICO');
    let spec = specsByCode.get(d.specCode);
    if (!spec) {
      const sr = await admin.req('/admin/specialties', {
        method: 'POST',
        csrf: true,
        body: { code: d.specCode, name: d.specName, description: 'Especialidad sintetica de prueba de carga' },
      });
      if (!sr.ok) throw new Error(`Spec ${d.specCode}: ${sr.status} ${JSON.stringify(sr.data)}`);
      spec = sr.data;
      specsByCode.set(d.specCode, spec);
    }
    let docObj = docsByCmp.get(d.cmp);
    if (!docObj) {
      const dr = await admin.req('/admin/doctors', {
        method: 'POST',
        csrf: true,
        body: { userId: u.id, specialtyId: spec.id, cmpNumber: d.cmp },
      });
      if (!dr.ok) throw new Error(`Doc ${d.cmp}: ${dr.status} ${JSON.stringify(dr.data)}`);
      docObj = dr.data;
      docsByCmp.set(d.cmp, docObj);
    }
    for (const day of [1, 2, 3, 4, 5]) {
      if (!existingSch.some((s) => s.doctorId === docObj.id && s.dayOfWeek === day)) {
        const sc = await admin.req('/admin/schedules', {
          method: 'POST',
          csrf: true,
          body: {
            doctorId: docObj.id,
            dayOfWeek: day,
            startTime: '08:00',
            endTime: '14:00',
            slotDurationMinutes: 20,
            consultorio: d.cons,
          },
        });
        if (!sc.ok) throw new Error(`Schedule ${d.cmp} d${day}: ${sc.status}`);
      }
    }
    doctorsOut.push({ doctorId: docObj.id, specialtyId: spec.id, specCode: d.specCode, cmp: d.cmp });
  }

  // 20 synthetic patients for concurrency & load tests
  const patientsOut = [];
  for (let i = 1; i <= 20; i++) {
    const doc = `880001${String(i).padStart(2, '0')}`;
    const email = `load.pac${i}@hhrh.local`;
    const u = await ensureUser(doc, `PacienteLoad${i}`, 'Sintetico', email, 'PACIENTE');
    const existingPid = psql(`SELECT id FROM patients WHERE user_id = '${u.id}' LIMIT 1;`);
    let patientId = existingPid;
    if (!patientId) {
      patientId = psql(`INSERT INTO patients (user_id, document_type, document_number, first_name, last_name, birth_date) VALUES ('${u.id}', 'DNI', '${doc}', 'PacienteLoad${i}', 'Sintetico', '1990-01-15') RETURNING id;`);
    }
    patientsOut.push({ doc, userId: u.id, patientId, email });
  }

  // Pre-seed 1 appointment for patient 1 so GET /appointments returns real data
  const p1 = new Client();
  await p1.login(patientsOut[0].doc, LOAD_PASS);
  const dateFrom = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
  const dateTo = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const avail = (await p1.req(`/availability?specialtyId=${doctorsOut[0].specialtyId}&dateFrom=${dateFrom}&dateTo=${dateTo}`)).data;
  const slots = avail?.slots || [];
  const myAppts = (await p1.req('/appointments')).data?.items || [];
  if (myAppts.length === 0 && slots.length > 5) {
    const bk = await p1.req('/appointments', {
      method: 'POST',
      csrf: true,
      body: {
        doctorId: slots[0].doctorId,
        specialtyId: slots[0].specialtyId,
        dateTime: slots[0].dateTime,
        bookingChannel: 'WEB',
      },
    });
    if (!bk.ok) throw new Error(`Seed appt: ${bk.status} ${JSON.stringify(bk.data)}`);
    console.log(`+ Seeded baseline appointment ${bk.data.code}`);
  }

  const out = {
    generatedAt: new Date().toISOString(),
    apiBase: API,
    database: PG_DB,
    redisDb: 2,
    dateFrom,
    dateTo,
    doctors: doctorsOut,
    contestedSlot: slots[2] || slots[1] || null,
    resilienceSlot: slots[4] || slots[3] || null,
    patients: patientsOut,
  };

  const outPath = path.join(process.cwd(), 'documentacion_HRH', '09-entrega-sprint-2', 'evidencias', 'load-fixtures.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log('LOAD_ENV_READY:', outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
