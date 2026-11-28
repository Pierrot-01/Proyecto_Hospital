import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const SCRIPTS_DIR = path.join(ROOT, 'documentacion_HRH', '09-entrega-sprint-2', 'scripts');
const EVID_DIR = path.join(ROOT, 'documentacion_HRH', '09-entrega-sprint-2', 'evidencias');
const API_LOCAL = 'http://localhost:3010/api/v1';
const API_DOCKER = 'http://host.docker.internal:3010/api/v1';
const LOAD_PASS = 'LoadTest#2026!';

const fixtures = JSON.parse(fs.readFileSync(path.join(EVID_DIR, 'load-fixtures.json'), 'utf8'));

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
  if (!lr.ok) throw new Error(`Login ${doc} failed: ${lr.status} ${await lr.text()}`);

  const cr2 = await fetch(`${API_LOCAL}/auth/csrf`, { headers: { cookie: cookieHeader() } });
  capture(cr2);
  const { csrfToken: t2 } = await cr2.json();

  return { doc, cookie: cookieHeader(), csrf: t2 };
}

function sampleResources() {
  try {
    const stats = execSync('docker stats --no-stream --format "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}" hhrh-postgres hhrh-redis', { encoding: 'utf8' }).trim();
    const pgConns = execSync('docker exec hhrh-postgres psql -U hhrh_admin -d hhrh_load -tAc "SELECT count(*) FROM pg_stat_activity WHERE datname=\'hhrh_load\';"', { encoding: 'utf8' }).trim();
    return { dockerStats: stats.split(/\r?\n/), pgActiveConns: Number(pgConns) };
  } catch (e) {
    return { error: e.message };
  }
}

function flushRedisLoadRateLimitOnly() {
  // We do NOT disable rate-limiting; we only clear Redis DB 2 keys between independent stages so each stage starts cleanly without leftover 1-minute window bleed from the previous stage.
  execSync('docker exec hhrh-redis redis-cli -n 2 FLUSHDB', { stdio: 'ignore' });
}

function parseK6Summary(jsonPath) {
  const s = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const m = s.metrics || {};
  return {
    totalReqs: m.http_reqs?.count ?? 0,
    rps: Number((m.http_reqs?.rate ?? 0).toFixed(2)),
    p50Ms: Number((m.http_req_duration?.med ?? 0).toFixed(2)),
    p95Ms: Number((m.http_req_duration?.['p(95)'] ?? 0).toFixed(2)),
    p99Ms: Number((m.http_req_duration?.['p(99)'] ?? 0).toFixed(2)),
    avgMs: Number((m.http_req_duration?.avg ?? 0).toFixed(2)),
    maxMs: Number((m.http_req_duration?.max ?? 0).toFixed(2)),
    status200: m.http_status_200?.count ?? 0,
    status429: m.http_status_429?.count ?? 0,
    status5xx: m.http_status_5xx?.count ?? 0,
    statusNetErr: m.http_status_neterr?.count ?? 0,
    statusOther: m.http_status_other?.count ?? 0,
    okP50Ms: Number((m['http_req_duration{expected_response:true}']?.med ?? 0).toFixed(2)),
    okP95Ms: Number((m['http_req_duration{expected_response:true}']?.['p(95)'] ?? 0).toFixed(2)),
    okP99Ms: Number((m['http_req_duration{expected_response:true}']?.['p(99)'] ?? 0).toFixed(2)),
    vusMax: m.vus_max?.max ?? 0,
  };
}

async function runProgressiveK6() {
  console.log('=== 1. k6 PROGRESSIVE LOAD TESTS (50 -> 200 -> 500 -> 1000 -> 2000 VUs) ===');
  const p1 = await loginSession(fixtures.patients[0].doc, LOAD_PASS);
  const stages = [
    { name: 'stage-50vu', vus: 50, duration: '20s' },
    { name: 'stage-200vu-eq01', vus: 200, duration: '20s' },
    { name: 'stage-500vu', vus: 500, duration: '20s' },
    { name: 'stage-1000vu-eq02', vus: 1000, duration: '20s' },
    { name: 'stage-2000vu-rubric', vus: 2000, duration: '20s' },
  ];

  const results = [];
  for (const st of stages) {
    flushRedisLoadRateLimitOnly();
    const sumFile = `k6-${st.name}.json`;
    const hostScripts = SCRIPTS_DIR.replace(/\\/g, '/');
    const hostEvid = EVID_DIR.replace(/\\/g, '/');
    console.log(`-> Running ${st.name} (${st.vus} VUs, ${st.duration})...`);
    const cmd = [
      'docker run --rm --add-host=host.docker.internal:host-gateway',
      `-v "${hostScripts}:/scripts:ro"`,
      `-v "${hostEvid}:/evid"`,
      `-e API_BASE="${API_DOCKER}"`,
      `-e SPEC_ID="${fixtures.doctors[0].specialtyId}"`,
      `-e DATE_FROM="${fixtures.dateFrom}"`,
      `-e DATE_TO="${fixtures.dateTo}"`,
      `-e COOKIE_HEADER="${p1.cookie}"`,
      `-e STAGE_VUS="${st.vus}"`,
      `-e STAGE_DURATION="${st.duration}"`,
      `grafana/k6:latest run --summary-export=/evid/${sumFile} /scripts/k6-load-progressive.js`,
    ].join(' ');

    let exitCode = 0;
    try {
      execSync(cmd, { stdio: 'pipe', timeout: 180_000 });
    } catch (err) {
      exitCode = err.status ?? 1;
    }
    const resources = sampleResources();
    const parsed = fs.existsSync(path.join(EVID_DIR, sumFile))
      ? parseK6Summary(path.join(EVID_DIR, sumFile))
      : { error: 'No summary exported' };

    const row = { stage: st.name, targetVus: st.vus, duration: st.duration, exitCode, ...parsed, resources };
    results.push(row);
    console.log(`   Result ${st.name}: reqs=${row.totalReqs} rps=${row.rps} p50=${row.p50Ms}ms p95=${row.p95Ms}ms p99=${row.p99Ms}ms (ok p95=${row.okP95Ms}ms) 200=${row.status200} 429=${row.status429} 5xx=${row.status5xx} netErr=${row.statusNetErr} pgConns=${resources.pgActiveConns}`);

    // Stop condition: if >50% network/connection drops (socket/CPU exhaustion) or container failed
    if (row.error || (row.totalReqs > 0 && row.statusNetErr / row.totalReqs > 0.5)) {
      console.log(`   STOP CONDITION triggered at ${st.name}: saturation/connection exhaustion (netErr=${row.statusNetErr}/${row.totalReqs})`);
      break;
    }
  }
  return results;
}

async function runConcurrencyEQ05() {
  console.log('=== 2. k6 CONCURRENCY TEST EQ-05 (100 simultaneous VUs -> same slot) ===');
  flushRedisLoadRateLimitOnly();
  // Authenticate 20 distinct synthetic patients (takes 40 reqs, well below 300/min limit, then clear RL counter so all 100 booking attempts run cleanly)
  const sessions = [];
  for (const p of fixtures.patients) {
    sessions.push(await loginSession(p.doc, LOAD_PASS));
  }
  flushRedisLoadRateLimitOnly();

  const slot = fixtures.contestedSlot;
  const hostScripts = SCRIPTS_DIR.replace(/\\/g, '/');
  const hostEvid = EVID_DIR.replace(/\\/g, '/');
  const sumFile = 'k6-eq05-concurrency.json';
  const sessFile = path.join(EVID_DIR, 'eq05-sessions.tmp.json');
  fs.writeFileSync(sessFile, JSON.stringify(sessions));

  const cmd = [
    'docker run --rm --add-host=host.docker.internal:host-gateway',
    `-v "${hostScripts}:/scripts:ro"`,
    `-v "${hostEvid}:/evid"`,
    `-e API_BASE="${API_DOCKER}"`,
    `-e DOCTOR_ID="${slot.doctorId}"`,
    `-e SPEC_ID="${slot.specialtyId}"`,
    `-e SLOT_DT="${slot.dateTime}"`,
    `grafana/k6:latest run --summary-export=/evid/${sumFile} /scripts/k6-concurrency-eq05.js`,
  ].join(' ');

  let exitCode = 0;
  try {
    execSync(cmd, { stdio: 'pipe', timeout: 60_000 });
  } catch (err) {
    exitCode = err.status ?? 1;
  } finally {
    if (fs.existsSync(sessFile)) fs.unlinkSync(sessFile);
  }

  const s = JSON.parse(fs.readFileSync(path.join(EVID_DIR, sumFile), 'utf8'));
  const m = s.metrics || {};
  const dbCount = Number(
    execSync(
      `docker exec hhrh-postgres psql -U hhrh_admin -d hhrh_load -tAc "SELECT count(*) FROM appointments WHERE doctor_id='${slot.doctorId}' AND date_time='${slot.dateTime}'::timestamptz AND status NOT IN ('CANCELADA','CANCELADA_HOSPITAL');"`,
      { encoding: 'utf8' },
    ).trim(),
  );

  const eq05 = {
    exitCode,
    vus: 100,
    slot: { doctorId: slot.doctorId, specialtyId: slot.specialtyId, dateTime: slot.dateTime },
    totalReqs: m.http_reqs?.count ?? 0,
    booked201: m.booking_201_created?.count ?? 0,
    conflict409: m.booking_409_conflict?.count ?? 0,
    rateLimited429: m.booking_429_ratelimit?.count ?? 0,
    techErrors: m.booking_tech_errors?.count ?? 0,
    p50Ms: Number((m.http_req_duration?.med ?? 0).toFixed(2)),
    p95Ms: Number((m.http_req_duration?.['p(95)'] ?? 0).toFixed(2)),
    p99Ms: Number((m.http_req_duration?.['p(99)'] ?? 0).toFixed(2)),
    dbActiveReservationsForSlot: dbCount,
  };
  console.log('   EQ-05 Result:', JSON.stringify(eq05));
  return eq05;
}

async function runPostgresAndRedisAnalysis() {
  console.log('=== 3. POSTGRESQL EXPLAIN ANALYZE & REDIS CACHE COLD VS WARM ===');
  flushRedisLoadRateLimitOnly();
  const p1 = await loginSession(fixtures.patients[0].doc, LOAD_PASS);
  const specId = fixtures.doctors[0].specialtyId;
  const docId = fixtures.doctors[0].doctorId;
  const patId = String(fixtures.patients[0].patientId).split(/\r?\n/)[0].trim();
  const url = `${API_LOCAL}/availability?specialtyId=${specId}&dateFrom=${fixtures.dateFrom}&dateTo=${fixtures.dateTo}`;
  const cacheKey = `cache:availability:${specId}:all:${fixtures.dateFrom}:${fixtures.dateTo}`;

  // Controlled comparison: 20 cold vs 20 warm iterations (well under 300/min RL)
  const coldTimes = [];
  for (let i = 0; i < 20; i++) {
    execSync(`docker exec hhrh-redis redis-cli -n 2 DEL "${cacheKey}"`, { stdio: 'ignore' });
    const t0 = performance.now();
    const r = await fetch(url, { headers: { cookie: p1.cookie } });
    await r.text();
    const dt = performance.now() - t0;
    if (r.status !== 200) throw new Error(`Cold iter ${i} status ${r.status}`);
    coldTimes.push(dt);
  }
  const ttlAfterSet = Number(execSync(`docker exec hhrh-redis redis-cli -n 2 TTL "${cacheKey}"`, { encoding: 'utf8' }).trim());

  const warmTimes = [];
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    const r = await fetch(url, { headers: { cookie: p1.cookie } });
    await r.text();
    const dt = performance.now() - t0;
    if (r.status !== 200) throw new Error(`Warm iter ${i} status ${r.status}`);
    warmTimes.push(dt);
  }

  // Verify cache invalidation upon booking a fresh slot
  const existsBeforeBook = Number(execSync(`docker exec hhrh-redis redis-cli -n 2 EXISTS "${cacheKey}"`, { encoding: 'utf8' }).trim());
  const availRes = await (await fetch(url, { headers: { cookie: p1.cookie } })).json();
  const freshSlot = availRes.slots?.[availRes.slots.length - 1];
  const p2 = await loginSession(fixtures.patients[1].doc, LOAD_PASS);
  let invalidatedAfterBook = false;
  if (freshSlot) {
    const bk = await fetch(`${API_LOCAL}/appointments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: p2.cookie, 'x-csrf-token': p2.csrf },
      body: JSON.stringify({
        doctorId: freshSlot.doctorId,
        specialtyId: freshSlot.specialtyId,
        dateTime: freshSlot.dateTime,
        bookingChannel: 'WEB',
      }),
    });
    if (bk.status === 201) {
      const existsAfterBook = Number(execSync(`docker exec hhrh-redis redis-cli -n 2 EXISTS "${cacheKey}"`, { encoding: 'utf8' }).trim());
      invalidatedAfterBook = existsBeforeBook === 1 && existsAfterBook === 0;
    }
  }

  const stats = (arr) => {
    const sorted = [...arr].sort((a, b) => a - b);
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    const p50 = sorted[Math.floor(sorted.length * 0.5)];
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    return { n: arr.length, minMs: Number(sorted[0].toFixed(2)), avgMs: Number(avg.toFixed(2)), p50Ms: Number(p50.toFixed(2)), p95Ms: Number(p95.toFixed(2)), maxMs: Number(sorted[sorted.length - 1].toFixed(2)) };
  };

  // EXPLAIN (ANALYZE, BUFFERS) for representative queries
  const queries = [
    {
      name: 'findSchedules_by_specialty',
      sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT ds.id, d.id, u.first_name, s.name FROM doctor_schedules ds INNER JOIN doctors d ON ds.doctor_id = d.id INNER JOIN users u ON d.user_id = u.id INNER JOIN specialties s ON d.specialty_id = s.id WHERE ds.active = true AND d.active = true AND d.specialty_id = '${specId}';`,
    },
    {
      name: 'findOccupiedSlots_by_doctor_range',
      sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT date_time FROM appointments WHERE doctor_id = '${docId}' AND date_time >= '${fixtures.dateFrom}T00:00:00Z'::timestamptz AND date_time <= '${fixtures.dateTo}T23:59:59Z'::timestamptz AND status NOT IN ('CANCELADA', 'CANCELADA_HOSPITAL');`,
    },
    {
      name: 'listAppointments_by_patient',
      sql: `EXPLAIN (ANALYZE, BUFFERS) SELECT a.id, a.code, a.date_time, a.status FROM appointments a WHERE a.patient_id = '${patId}' ORDER BY a.date_time DESC LIMIT 20;`,
    },
  ];

  const explainPlans = {};
  for (const q of queries) {
    explainPlans[q.name] = execSync(
      `docker exec hhrh-postgres psql -U hhrh_admin -d hhrh_load -c "${q.sql.replace(/"/g, '\\"')}"`,
      { encoding: 'utf8' },
    ).trim();
  }

  // List indexes & constraints on appointments
  const indexesAndConstraints = execSync(
    `docker exec hhrh-postgres psql -U hhrh_admin -d hhrh_load -c "\\d appointments"`,
    { encoding: 'utf8' },
  ).trim();

  const analysis = {
    cacheKey,
    ttlSecondsObserved: ttlAfterSet,
    existsBeforeBook,
    invalidatedAfterBook,
    cold: stats(coldTimes),
    warm: stats(warmTimes),
    explainPlans,
    appointmentsTableSchema: indexesAndConstraints,
  };
  console.log('   Cache cold vs warm:', JSON.stringify({ cold: analysis.cold, warm: analysis.warm, ttl: ttlAfterSet, invalidatedAfterBook }));
  return analysis;
}

async function main() {
  const skipProgressive = process.env.SKIP_PROGRESSIVE === '1';
  let progressive;
  if (skipProgressive) {
    const names = [
      { name: 'stage-50vu', vus: 50, duration: '20s' },
      { name: 'stage-200vu-eq01', vus: 200, duration: '20s' },
      { name: 'stage-500vu', vus: 500, duration: '20s' },
      { name: 'stage-1000vu-eq02', vus: 1000, duration: '20s' },
      { name: 'stage-2000vu-rubric', vus: 2000, duration: '20s' },
    ];
    progressive = names.map((st) => ({
      stage: st.name,
      targetVus: st.vus,
      duration: st.duration,
      ...parseK6Summary(path.join(EVID_DIR, `k6-${st.name}.json`)),
    }));
  } else {
    progressive = await runProgressiveK6();
  }
  const skipEq05 = process.env.SKIP_EQ05 === '1';
  let eq05;
  if (skipEq05) {
    const s = JSON.parse(fs.readFileSync(path.join(EVID_DIR, 'k6-eq05-concurrency.json'), 'utf8'));
    const m = s.metrics || {};
    const slot = fixtures.contestedSlot;
    const dbCount = Number(
      execSync(
        `docker exec hhrh-postgres psql -U hhrh_admin -d hhrh_load -tAc "SELECT count(*) FROM appointments WHERE doctor_id='${slot.doctorId}' AND date_time='${slot.dateTime}'::timestamptz AND status NOT IN ('CANCELADA','CANCELADA_HOSPITAL');"`,
        { encoding: 'utf8' },
      ).trim(),
    );
    eq05 = {
      exitCode: 0,
      vus: 100,
      slot: { doctorId: slot.doctorId, specialtyId: slot.specialtyId, dateTime: slot.dateTime },
      totalReqs: m.http_reqs?.count ?? 0,
      booked201: m.booking_201_created?.count ?? 0,
      conflict409: m.booking_409_conflict?.count ?? 0,
      rateLimited429: m.booking_429_ratelimit?.count ?? 0,
      techErrors: m.booking_tech_errors?.count ?? 0,
      p50Ms: Number((m.http_req_duration?.med ?? 0).toFixed(2)),
      p95Ms: Number((m.http_req_duration?.['p(95)'] ?? 0).toFixed(2)),
      p99Ms: Number((m.http_req_duration?.['p(99)'] ?? 0).toFixed(2)),
      dbActiveReservationsForSlot: dbCount,
    };
  } else {
    eq05 = await runConcurrencyEQ05();
  }
  const pgRedis = await runPostgresAndRedisAnalysis();

  const report = {
    executedAt: new Date().toISOString(),
    environment: { database: 'hhrh_load', redisDb: 2, apiPort: 3010 },
    progressiveLoad: progressive,
    concurrencyEQ05: eq05,
    postgresAndRedis: pgRedis,
  };

  const outPath = path.join(EVID_DIR, 'sprint2-benchmarks.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log('BENCHMARKS_SAVED:', outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
