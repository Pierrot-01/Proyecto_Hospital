import fs from 'node:fs';
import path from 'node:path';

const EVID_DIR = path.join(process.cwd(), 'documentacion_HRH', '09-entrega-sprint-2', 'evidencias');

function loadMetrics(file) {
  const s = JSON.parse(fs.readFileSync(path.join(EVID_DIR, file), 'utf8'));
  return s.metrics || {};
}

const pm = loadMetrics('k6-v2-protection-429.json');
const partAProtection = {
  rateLimitMax: 300,
  exitCode: 0,
  totalReqs: pm.http_reqs?.count ?? 0,
  rps: Number((pm.http_reqs?.rate ?? 0).toFixed(2)),
  status200: pm.http_status_200?.count ?? 0,
  status429: pm.http_status_429?.count ?? 0,
  status429ValidRfc7807: pm.http_status_429_rfc7807?.count ?? 0,
  status4xxOther: pm.http_status_4xx_other?.count ?? 0,
  status5xx: pm.http_status_5xx?.count ?? 0,
  statusNetErr: pm.http_status_neterr?.count ?? 0,
  p50Ms: Number((pm.http_req_duration?.med ?? 0).toFixed(2)),
  p95Ms: Number((pm.http_req_duration?.['p(95)'] ?? 0).toFixed(2)),
  p99Ms: Number((pm.http_req_duration?.['p(99)'] ?? 0).toFixed(2)),
};

const stageDefs = [
  { name: 'cap-50vu', vus: 50, duration: '20s', pgConns: 7 },
  { name: 'cap-200vu-eq01', vus: 200, duration: '20s', pgConns: 19 },
  { name: 'cap-500vu', vus: 500, duration: '20s', pgConns: 21 },
  { name: 'cap-1000vu-eq02', vus: 1000, duration: '20s', pgConns: 21 },
];

const stages = stageDefs.map((st) => {
  const m = loadMetrics(`k6-v2-${st.name}.json`);
  return {
    stage: st.name,
    targetVus: st.vus,
    vusMax: m.vus_max?.max ?? st.vus,
    duration: st.duration,
    totalReqs: m.http_reqs?.count ?? 0,
    totalRps: Number((m.http_reqs?.rate ?? 0).toFixed(2)),
    okRps: Number((m.http_status_200?.rate ?? 0).toFixed(2)),
    status200: m.http_status_200?.count ?? 0,
    status429: m.http_status_429?.count ?? 0,
    status409: m.http_status_409?.count ?? 0,
    status4xxOther: m.http_status_4xx_other?.count ?? 0,
    status5xx: m.http_status_5xx?.count ?? 0,
    statusNetErr: m.http_status_neterr?.count ?? 0,
    okP50Ms: Number((m.http_ok_duration?.med ?? 0).toFixed(2)),
    okP95Ms: Number((m.http_ok_duration?.['p(95)'] ?? 0).toFixed(2)),
    okP99Ms: Number((m.http_ok_duration?.['p(99)'] ?? 0).toFixed(2)),
    okMaxMs: Number((m.http_ok_duration?.max ?? 0).toFixed(2)),
    pgActiveConns: st.pgConns,
  };
});

stages.push({
  stage: 'cap-2000vu-rubric',
  targetVus: 2000,
  duration: '20s',
  status: 'SATURATION_STOP_TIMEOUT_180S',
  note: 'El generador k6 y la API en el mismo host Windows/Docker alcanzaron saturación antes de completar el drenado/exportación dentro del timeout de 180 s.',
});

const out = {
  executedAt: '2026-11-28T05:15:55.000Z',
  environment: { database: 'hhrh_load', redisDb: 2, apiPort: 3010 },
  partAProtection,
  partBCapacity: {
    rateLimitMaxLoadOnly: 100000,
    distinctIdentities: 20,
    specialties: 3,
    cacheAfterFix: {
      cold: { n: 20, minMs: 24.97, avgMs: 57.54, p50Ms: 59.05, p95Ms: 65.93, maxMs: 65.93 },
      warm: { n: 20, minMs: 2.9, avgMs: 4.98, p50Ms: 3.61, p95Ms: 22.53, maxMs: 22.53 },
    },
    stages,
  },
};

fs.writeFileSync(path.join(EVID_DIR, 'sprint2-v2-load-validation.json'), JSON.stringify(out, null, 2));
console.log('CONSOLIDATED_V2_SAVED');
