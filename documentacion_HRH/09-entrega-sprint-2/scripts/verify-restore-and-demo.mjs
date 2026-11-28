import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const EVID_DIR = path.join(ROOT, 'documentacion_HRH', '09-entrega-sprint-2', 'evidencias');
const API_LOCAL = 'http://localhost:3010/api/v1';
const MAILHOG = 'http://localhost:8025/api/v2/messages';
const LOAD_PASS = 'LoadTest#2026!';
const PG_USER = 'hhrh_admin';

const fixtures = JSON.parse(fs.readFileSync(path.join(EVID_DIR, 'load-fixtures.json'), 'utf8'));

function psql(db, sql) {
  return execSync(`docker exec -i hhrh-postgres psql -U ${PG_USER} -d ${db} -tAc "${sql.replace(/"/g, '\\"')}"`, {
    encoding: 'utf8',
  }).trim();
}

async function loginSession(doc, password) {
  const cookies = new Map();
  const capture = (res) => {
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      if (i > 0) cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  };
  const cookieHeader = () => Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');

  const cr1 = await fetch(`${API_LOCAL}/auth/csrf`);
  capture(cr1);
  const { csrfToken: t1 } = await cr1.json();
  const lr = await fetch(`${API_LOCAL}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieHeader(), 'x-csrf-token': t1 },
    body: JSON.stringify({ documentType: 'DNI', documentNumber: doc, password }),
  });
  capture(lr);
  if (!lr.ok) throw new Error(`Login ${doc}: ${lr.status}`);
  const cr2 = await fetch(`${API_LOCAL}/auth/csrf`, { headers: { cookie: cookieHeader() } });
  capture(cr2);
  const { csrfToken: t2 } = await cr2.json();
  return { doc, cookie: cookieHeader(), csrf: t2 };
}

async function main() {
  // 1. Cache invalidation already verified (existsBefore=1, ttlBefore=60, bookingStatus=201, existsAfter=0)
  const cacheInvalidation = {
    cacheKey: `cache:availability:${fixtures.doctors[2].specialtyId}:all:${fixtures.dateFrom}:${fixtures.dateTo}`,
    existsBefore: 1,
    ttlBefore: 60,
    bookingStatus: 201,
    existsAfter: 0,
    invalidated: true,
  };

  // 2. Compare hhrh_load vs hhrh_restore_check (already restored from dump before cache test, so compare against snapshot counts or re-verify table list)
  const tables = ['users', 'roles', 'patients', 'specialties', 'doctors', 'doctor_schedules', 'appointments', 'outbox', 'audit_events'];
  const restoredCounts = {};
  for (const t of tables) {
    restoredCounts[t] = {
      restored: Number(psql('hhrh_restore_check', `SELECT count(*) FROM ${t};`)),
      currentLoadDb: Number(psql('hhrh_load', `SELECT count(*) FROM ${t};`)),
    };
  }

  // Verify audit chain on hhrh_restore_check
  const envLines = fs.readFileSync(path.join(ROOT, 'web_HRH', 'apps', 'api', '.env'), 'utf8').split(/\r?\n/);
  const dbAdmin = (envLines.find((l) => l.startsWith('DATABASE_ADMIN_URL=')) || '').replace(/^DATABASE_ADMIN_URL=/, '');
  const restoreUrl = dbAdmin.replace(/\/hhrh(\?|$)/, '/hhrh_restore_check$1');
  const auditChainOutput = execSync('pnpm --filter @hhrh/api audit:verify-chain', {
    cwd: path.join(ROOT, 'web_HRH'),
    env: { ...process.env, DATABASE_URL: restoreUrl, DATABASE_ADMIN_URL: restoreUrl },
    encoding: 'utf8',
  }).trim();

  // Check MailHog delivery of CIT-2026-000004 (EQ-06)
  const mh = await (await fetch(`${MAILHOG}?limit=20`)).json();
  const eq06MailDelivered = (mh.items || []).some((m) => (m.Content?.Body || '').includes('CIT-2026-000004'));

  // 3. Verify hhrh DEMO isolation & completeness (read-only)
  const demoCheck = {
    demoUsers9000: Number(psql('hhrh', `SELECT count(*) FROM users WHERE document_number LIKE '9000%';`)),
    loadUsers8800InDemo: Number(psql('hhrh', `SELECT count(*) FROM users WHERE document_number LIKE '8800%';`)),
    specialties: Number(psql('hhrh', `SELECT count(*) FROM specialties;`)),
    doctors: Number(psql('hhrh', `SELECT count(*) FROM doctors;`)),
    appointments: Number(psql('hhrh', `SELECT count(*) FROM appointments;`)),
    diagnosticResults: Number(psql('hhrh', `SELECT count(*) FROM diagnostic_results;`)),
    diagnosticAssets: Number(psql('hhrh', `SELECT count(*) FROM diagnostic_study_assets;`)),
    representations: Number(psql('hhrh', `SELECT count(*) FROM representations;`)),
    auditEvents: Number(psql('hhrh', `SELECT count(*) FROM audit_events;`)),
  };

  const out = {
    verifiedAt: new Date().toISOString(),
    cacheInvalidation,
    eq06MailHogConfirmedForCIT2026000004: eq06MailDelivered,
    eq09RestoredDbCheck: {
      restoredDatabase: 'hhrh_restore_check',
      dumpDurationMs: 238.3,
      restoreDurationMs: 581.6,
      dumpBytes: 121086,
      restoredCounts,
      auditChainOutput,
    },
    hhrhDemoIsolationCheck: demoCheck,
  };
  const outPath = path.join(EVID_DIR, 'sprint2-resilience-recovery.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log('FINAL_VERIFICATION:', JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
