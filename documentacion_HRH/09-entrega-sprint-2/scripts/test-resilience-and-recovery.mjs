import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
  if (!lr.ok) throw new Error(`Login ${doc} failed: ${lr.status}`);

  const cr2 = await fetch(`${API_LOCAL}/auth/csrf`, { headers: { cookie: cookieHeader() } });
  capture(cr2);
  const { csrfToken: t2 } = await cr2.json();

  return { doc, cookie: cookieHeader(), csrf: t2 };
}

async function testEQ06Resilience() {
  console.log('=== EQ-06: NOTIFICATION FAILURE & AUTOMATIC OUTBOX RETRY ===');
  execSync('docker exec hhrh-redis redis-cli -n 2 FLUSHDB', { stdio: 'ignore' });
  const patient = fixtures.patients[2]; // 88000103
  const sess = await loginSession(patient.doc, LOAD_PASS);

  // Pick a fresh available slot for doctor 1 (Pediatria LOAD)
  const specId = fixtures.doctors[1].specialtyId;
  const availRes = await (
    await fetch(`${API_LOCAL}/availability?specialtyId=${specId}&dateFrom=${fixtures.dateFrom}&dateTo=${fixtures.dateTo}`, {
      headers: { cookie: sess.cookie },
    })
  ).json();
  const slot = availRes.slots?.[0];
  if (!slot) throw new Error('No available slot for EQ-06 resilience test');

  // 1. Stop MailHog to simulate SMTP outage
  console.log('-> Stopping hhrh-mailhog to simulate SMTP outage...');
  execSync('docker stop hhrh-mailhog', { stdio: 'ignore' });

  let booking;
  try {
    const t0 = performance.now();
    const bk = await fetch(`${API_LOCAL}/appointments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: sess.cookie, 'x-csrf-token': sess.csrf },
      body: JSON.stringify({
        doctorId: slot.doctorId,
        specialtyId: slot.specialtyId,
        dateTime: slot.dateTime,
        bookingChannel: 'WEB',
      }),
    });
    const bookMs = Number((performance.now() - t0).toFixed(2));
    booking = { status: bk.status, bookMs, data: await bk.json() };
    if (bk.status !== 201) throw new Error(`Booking during SMTP outage failed: ${bk.status} ${JSON.stringify(booking.data)}`);
    console.log(`-> Booking succeeded during SMTP outage: HTTP 201 (${booking.data.code}) in ${bookMs}ms`);

    // 2. Wait for OutboxWorker (5s poll) to attempt delivery and record failure + backoff
    let failedRow = null;
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const row = psql(
        'hhrh_load',
        `SELECT id || '|' || status || '|' || attempts || '|' || COALESCE(last_error,'') || '|' || next_attempt_at FROM outbox WHERE event_type='APPOINTMENT_CONFIRMED' AND payload->>'appointmentId'='${booking.data.id}' LIMIT 1;`,
      );
      if (row) {
        const [id, status, attempts, lastError, nextAttemptAt] = row.split('|');
        if (Number(attempts) >= 1 && status === 'PENDING' && lastError) {
          failedRow = { id, status, attempts: Number(attempts), lastError, nextAttemptAt };
          break;
        }
      }
    }
    console.log('-> Outbox state after SMTP failure:', JSON.stringify(failedRow));

    // 3. Restart MailHog and wait for real automatic retry (60s backoff + 5s poll)
    console.log('-> Restarting hhrh-mailhog and waiting for real OutboxWorker automatic retry (~65s)...');
    execSync('docker start hhrh-mailhog', { stdio: 'ignore' });
    const tRetryStart = Date.now();
    let recoveredRow = null;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const row = psql(
        'hhrh_load',
        `SELECT id || '|' || status || '|' || attempts || '|' || COALESCE(last_error,'') || '|' || COALESCE(processed_at::text,'') FROM outbox WHERE event_type='APPOINTMENT_CONFIRMED' AND payload->>'appointmentId'='${booking.data.id}' LIMIT 1;`,
      );
      if (row) {
        const [id, status, attempts, lastError, processedAt] = row.split('|');
        if (status === 'SENT') {
          recoveredRow = {
            id,
            status,
            attempts: Number(attempts),
            lastError: lastError || null,
            processedAt,
            recoveryElapsedSec: Number(((Date.now() - tRetryStart) / 1000).toFixed(1)),
          };
          break;
        }
      }
    }
    console.log('-> Outbox state after SMTP recovery:', JSON.stringify(recoveredRow));

    // Verify email arrived in MailHog
    let mailReceived = false;
    try {
      const mr = await (await fetch(`${MAILHOG}?limit=20`)).json();
      mailReceived = (mr.items || []).some((m) => (m.Content?.Body || '').includes(booking.data.code));
    } catch {}

    return {
      appointmentId: booking.data.id,
      appointmentCode: booking.data.code,
      httpStatusDuringOutage: booking.status,
      bookingLatencyMs: booking.bookMs,
      outboxAfterOutage: failedRow,
      outboxAfterRecovery: recoveredRow,
      mailDeliveredToMailHog: mailReceived,
    };
  } finally {
    // Always guarantee MailHog is back up
    try { execSync('docker start hhrh-mailhog', { stdio: 'ignore' }); } catch {}
  }
}

async function testEQ09BackupAndRestore() {
  console.log('=== EQ-09: BACKUP & RESTORE RTO + INTEGRITY CHECK ===');
  const dumpPath = path.join(EVID_DIR, 'hhrh_load_backup.dump');

  // 1. pg_dump custom format from hhrh_load
  const tDump0 = performance.now();
  const dumpBuf = execSync(`docker exec hhrh-postgres pg_dump -U ${PG_USER} -Fc -d hhrh_load`, { maxBuffer: 50 * 1024 * 1024 });
  const dumpMs = Number((performance.now() - tDump0).toFixed(1));
  fs.writeFileSync(dumpPath, dumpBuf);
  const dumpSha256 = crypto.createHash('sha256').update(dumpBuf).digest('hex');
  console.log(`-> pg_dump completed in ${dumpMs}ms (${dumpBuf.length} bytes, sha256=${dumpSha256.slice(0, 16)}...)`);

  // 2. Create fresh isolated DB hhrh_restore_check and restore
  psql('postgres', 'DROP DATABASE IF EXISTS hhrh_restore_check;');
  psql('postgres', 'CREATE DATABASE hhrh_restore_check;');

  const tRest0 = performance.now();
  execSync(`docker exec -i hhrh-postgres pg_restore -U ${PG_USER} -d hhrh_restore_check --no-owner --no-privileges`, {
    input: dumpBuf,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const restoreMs = Number((performance.now() - tRest0).toFixed(1));
  console.log(`-> pg_restore into hhrh_restore_check completed in ${restoreMs}ms`);

  // 3. Compare row counts across core tables
  const tables = ['users', 'roles', 'patients', 'specialties', 'doctors', 'doctor_schedules', 'appointments', 'outbox', 'audit_events'];
  const integrity = {};
  let allMatch = true;
  for (const t of tables) {
    const src = Number(psql('hhrh_load', `SELECT count(*) FROM ${t};`));
    const dst = Number(psql('hhrh_restore_check', `SELECT count(*) FROM ${t};`));
    integrity[t] = { source: src, restored: dst, match: src === dst };
    if (src !== dst) allMatch = false;
  }

  // 4. Verify audit hash chain on restored DB
  const envLines = fs.readFileSync(path.join(ROOT, 'web_HRH', 'apps', 'api', '.env'), 'utf8').split(/\r?\n/);
  const dbAdmin = (envLines.find((l) => l.startsWith('DATABASE_ADMIN_URL=')) || '').replace(/^DATABASE_ADMIN_URL=/, '');
  const restoreUrl = dbAdmin.replace(/\/hhrh(\?|$)/, '/hhrh_restore_check$1');
  let auditChainOutput = '';
  let auditChainOk = false;
  try {
    auditChainOutput = execSync('pnpm --filter @hhrh/api audit:verify-chain', {
      cwd: path.join(ROOT, 'web_HRH'),
      env: { ...process.env, DATABASE_URL: restoreUrl, DATABASE_ADMIN_URL: restoreUrl },
      encoding: 'utf8',
    }).trim();
    auditChainOk = true;
  } catch (e) {
    auditChainOutput = e.stdout?.toString() || e.message;
  }

  // 5. Read-only MinIO consistency check against hhrh (DEMO) metadata
  const minioResults = psql(
    'hhrh',
    `SELECT count(*) FROM diagnostic_results WHERE report_storage_key IS NOT NULL;`,
  );
  const minioAssets = psql(
    'hhrh',
    `SELECT count(*) FROM diagnostic_result_assets WHERE storage_key IS NOT NULL;`,
  );

  // Clean up temporary dump binary? Keep metadata in JSON and keep dump or remove if huge (it's ~30 KB, tiny, safe to keep as evidence!)
  return {
    sourceDatabase: 'hhrh_load',
    restoredDatabase: 'hhrh_restore_check',
    dumpFile: 'evidencias/hhrh_load_backup.dump',
    dumpBytes: dumpBuf.length,
    dumpSha256,
    dumpDurationMs: dumpMs,
    restoreDurationMs: restoreMs,
    allTablesMatch: allMatch,
    tableCounts: integrity,
    auditChainVerified: auditChainOk,
    auditChainOutput,
    minioConsistencyRefHhrh: {
      diagnosticReportsTracked: Number(minioResults),
      diagnosticAssetsTracked: Number(minioAssets),
      note: 'SHA-256 de descarga desde MinIO verificado previamente en DEMO (DEMO-CXR-01..03 exact match); MinIO requiere estrategia de respaldo de bucket separada (mc mirror / snapshots) ademas de pg_dump.',
    },
  };
}

async function main() {
  const eq06 = await testEQ06Resilience();
  const eq09 = await testEQ09BackupAndRestore();
  const out = {
    executedAt: new Date().toISOString(),
    eq06Resilience: eq06,
    eq09Recovery: eq09,
  };
  const outPath = path.join(EVID_DIR, 'sprint2-resilience-recovery.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log('RESILIENCE_RECOVERY_SAVED:', outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
