import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawn } from 'node:child_process';

const ROOT = process.cwd();
const SCRIPTS_DIR = path.join(ROOT, 'documentacion_HRH', '09-entrega-sprint-2', 'scripts');
const EVID_DIR = path.join(ROOT, 'documentacion_HRH', '09-entrega-sprint-2', 'evidencias');
const API_LOCAL = 'http://localhost:3010/api/v1';
const API_DOCKER = 'http://host.docker.internal:3010/api/v1';
const LOAD_PASS = 'LoadTest#2026!';

const fixtures = JSON.parse(fs.readFileSync(path.join(EVID_DIR, 'load-fixtures.json'), 'utf8'));
const envLines = fs.readFileSync(path.join(ROOT, 'web_HRH', 'apps', 'api', '.env'), 'utf8').split(/\r?\n/);
const baseEnv = {};
for (const line of envLines) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) baseEnv[m[1]] = m[2];
}

function startLoadApi(rateLimitMax) {
  const dbAdmin = baseEnv.DATABASE_ADMIN_URL.replace(/\/hhrh(\?|$)/, '/hhrh_load$1');
  const dbUrl = baseEnv.DATABASE_URL.replace(/\/hhrh(\?|$)/, '/hhrh_load$1');
  const child = spawn('node', ['dist/main.js'], {
    cwd: path.join(ROOT, 'web_HRH', 'apps', 'api'),
    env: {
      ...process.env,
      ...baseEnv,
      PORT: '3010',
      HOST: '0.0.0.0',
      NODE_ENV: 'development',
      DATABASE_ADMIN_URL: dbAdmin,
      DATABASE_URL: dbUrl,
      REDIS_URL: 'redis://localhost:6379/2',
      MINIO_BUCKET_DIAGNOSTICS: 'hhrh-load',
      RATE_LIMIT_MAX: String(rateLimitMax),
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  child.stderr.on('data', (d) => process.stderr.write(`[API-3010] ${d}`));
  return child;
}

async function waitApiReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${API_LOCAL}/auth/csrf`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Load API on port 3010 did not become ready');
}

async function stopLoadApi(child) {
  if (!child || child.killed) return;
  child.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 800));
  if (!child.killed) {
    try { child.kill('SIGKILL'); } catch {}
  }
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

function flushRedis2() {
  execSync('docker exec hhrh-redis redis-cli -n 2 FLUSHDB', { stdio: 'ignore' });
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

async function runPartAProtection() {
  console.log('=== PART A: RATE-LIMIT PROTECTION TEST (default RATE_LIMIT_MAX=300) ===');
  flushRedis2();
  const api = startLoadApi(300);
  try {
    await waitApiReady();
    const p1 = await loginSession(fixtures.patients[0].doc, LOAD_PASS);
    flushRedis2();
    const hostScripts = SCRIPTS_DIR.replace(/\\/g, '/');
    const hostEvid = EVID_DIR.replace(/\\/g, '/');
    const sumFile = 'k6-v2-protection-429.json';
    const cmd = [
      'docker run --rm --add-host=host.docker.internal:host-gateway',
      `-v "${hostScripts}:/scripts:ro"`,
      `-v "${hostEvid}:/evid"`,
      `-e API_BASE="${API_DOCKER}"`,
      `-e SPEC_ID="${fixtures.doctors[0].specialtyId}"`,
      `-e DATE_FROM="${fixtures.dateFrom}"`,
      `-e DATE_TO="${fixtures.dateTo}"`,
      `-e COOKIE_HEADER="${p1.cookie}"`,
      `grafana/k6:latest run --summary-export=/evid/${sumFile} /scripts/k6-protection-429.js`,
    ].join(' ');
    let exitCode = 0;
    try { execSync(cmd, { stdio: 'pipe', timeout: 60_000 }); } catch (e) { exitCode = e.status ?? 1; }
    const s = JSON.parse(fs.readFileSync(path.join(EVID_DIR, sumFile), 'utf8'));
    const m = s.metrics || {};
    const res = {
      rateLimitMax: 300,
      exitCode,
      totalReqs: m.http_reqs?.count ?? 0,
      rps: Number((m.http_reqs?.rate ?? 0).toFixed(2)),
      status200: m.http_status_200?.count ?? 0,
      status429: m.http_status_429?.count ?? 0,
      status429ValidRfc7807: m.http_status_429_rfc7807?.count ?? 0,
      status4xxOther: m.http_status_4xx_other?.count ?? 0,
      status5xx: m.http_status_5xx?.count ?? 0,
      statusNetErr: m.http_status_neterr?.count ?? 0,
      p50Ms: Number((m.http_req_duration?.med ?? 0).toFixed(2)),
      p95Ms: Number((m.http_req_duration?.['p(95)'] ?? 0).toFixed(2)),
      p99Ms: Number((m.http_req_duration?.['p(99)'] ?? 0).toFixed(2)),
    };
    console.log('   Protection Result:', JSON.stringify(res));
    return res;
  } finally {
    await stopLoadApi(api);
  }
}

async function runPartBCapacityAndCache() {
  console.log('=== PART B: CAPACITY TEST (isolated hhrh_load, RATE_LIMIT_MAX=100000, 20 identities, 3 specialties) ===');
  flushRedis2();
  const api = startLoadApi(100000);
  const sessFile = path.join(EVID_DIR, 'load-sessions.tmp.json');
  try {
    await waitApiReady();

    // 1. Measure Cold vs Warm AFTER N+1 fix (comparable 20 cold + 20 warm)
    const p1 = await loginSession(fixtures.patients[0].doc, LOAD_PASS);
    const specId0 = fixtures.doctors[0].specialtyId;
    const availUrl = `${API_LOCAL}/availability?specialtyId=${specId0}&dateFrom=${fixtures.dateFrom}&dateTo=${fixtures.dateTo}`;
    const cacheKey = `cache:availability:${specId0}:all:${fixtures.dateFrom}:${fixtures.dateTo}`;

    const coldTimes = [];
    for (let i = 0; i < 20; i++) {
      execSync(`docker exec hhrh-redis redis-cli -n 2 DEL "${cacheKey}"`, { stdio: 'ignore' });
      const t0 = performance.now();
      const r = await fetch(availUrl, { headers: { cookie: p1.cookie } });
      await r.text();
      if (r.status !== 200) throw new Error(`Cold ${i}: ${r.status}`);
      coldTimes.push(performance.now() - t0);
    }
    const warmTimes = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const r = await fetch(availUrl, { headers: { cookie: p1.cookie } });
      await r.text();
      if (r.status !== 200) throw new Error(`Warm ${i}: ${r.status}`);
      warmTimes.push(performance.now() - t0);
    }
    const calcStats = (arr) => {
      const sorted = [...arr].sort((a, b) => a - b);
      return {
        n: arr.length,
        minMs: Number(sorted[0].toFixed(2)),
        avgMs: Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)),
        p50Ms: Number(sorted[Math.floor(sorted.length * 0.5)].toFixed(2)),
        p95Ms: Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(2)),
        maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
      };
    };
    const cacheAfterFix = { cold: calcStats(coldTimes), warm: calcStats(warmTimes) };
    console.log('   Cache Cold vs Warm (after N+1 fix):', JSON.stringify(cacheAfterFix));

    // 2. Authenticate 20 distinct synthetic load patients
    const sessions = [p1];
    for (let i = 1; i < fixtures.patients.length; i++) {
      sessions.push(await loginSession(fixtures.patients[i].doc, LOAD_PASS));
    }
    fs.writeFileSync(sessFile, JSON.stringify(sessions));

    const specIds = fixtures.doctors.map((d) => d.specialtyId);
    const stages = [
      { name: 'cap-50vu', vus: 50, duration: '20s' },
      { name: 'cap-200vu-eq01', vus: 200, duration: '20s' },
      { name: 'cap-500vu', vus: 500, duration: '20s' },
      { name: 'cap-1000vu-eq02', vus: 1000, duration: '20s' },
      { name: 'cap-2000vu-rubric', vus: 2000, duration: '20s' },
    ];

    const hostScripts = SCRIPTS_DIR.replace(/\\/g, '/');
    const hostEvid = EVID_DIR.replace(/\\/g, '/');
    const stageResults = [];

    for (const st of stages) {
      const sumFile = `k6-v2-${st.name}.json`;
      console.log(`-> Running ${st.name} (${st.vus} VUs, ${st.duration})...`);
      const cmd = [
        'docker run --rm --add-host=host.docker.internal:host-gateway',
        `-v "${hostScripts}:/scripts:ro"`,
        `-v "${hostEvid}:/evid"`,
        `-e API_BASE="${API_DOCKER}"`,
        `-e SPEC_IDS_CSV="${specIds.join(',')}"`,
        `-e DATE_FROM="${fixtures.dateFrom}"`,
        `-e DATE_TO="${fixtures.dateTo}"`,
        `-e STAGE_VUS="${st.vus}"`,
        `-e STAGE_DURATION="${st.duration}"`,
        `grafana/k6:latest run --summary-export=/evid/${sumFile} /scripts/k6-capacity-progressive.js`,
      ].join(' ');

      let exitCode = 0;
      try {
        execSync(cmd, { stdio: 'pipe', timeout: 180_000 });
      } catch (e) {
        exitCode = e.status ?? 1;
      }

      const resources = sampleResources();
      const s = JSON.parse(fs.readFileSync(path.join(EVID_DIR, sumFile), 'utf8'));
      const m = s.metrics || {};
      const totalReqs = m.http_reqs?.count ?? 0;
      const okCount = m.http_status_200?.count ?? 0;
      const totalRps = Number((m.http_reqs?.rate ?? 0).toFixed(2));
      const okRps = Number((m.http_status_200?.rate ?? 0).toFixed(2));
      const row = {
        stage: st.name,
        targetVus: st.vus,
        vusMax: m.vus_max?.max ?? 0,
        duration: st.duration,
        exitCode,
        totalReqs,
        totalRps,
        okRps,
        status200: okCount,
        status429: m.http_status_429?.count ?? 0,
        status409: m.http_status_409?.count ?? 0,
        status4xxOther: m.http_status_4xx_other?.count ?? 0,
        status5xx: m.http_status_5xx?.count ?? 0,
        statusNetErr: m.http_status_neterr?.count ?? 0,
        okP50Ms: Number((m.http_ok_duration?.med ?? 0).toFixed(2)),
        okP95Ms: Number((m.http_ok_duration?.['p(95)'] ?? 0).toFixed(2)),
        okP99Ms: Number((m.http_ok_duration?.['p(99)'] ?? 0).toFixed(2)),
        okMaxMs: Number((m.http_ok_duration?.max ?? 0).toFixed(2)),
        resources,
      };
      stageResults.push(row);
      console.log(`   ${st.name}: ok=${row.status200}/${row.totalReqs} okRps=${row.okRps} okP50=${row.okP50Ms}ms okP95=${row.okP95Ms}ms okP99=${row.okP99Ms}ms 429=${row.status429} 5xx=${row.status5xx} netErr=${row.statusNetErr} pgConns=${resources.pgActiveConns}`);

      if (row.totalReqs > 0 && (row.statusNetErr + row.status5xx) / row.totalReqs > 0.2) {
        console.log(`   STOP CONDITION triggered at ${st.name}: technical/network failure rate > 20%`);
        break;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }

    return { rateLimitMaxLoadOnly: 100000, distinctIdentities: sessions.length, specialties: specIds.length, cacheAfterFix, stages: stageResults };
  } finally {
    if (fs.existsSync(sessFile)) fs.unlinkSync(sessFile);
    await stopLoadApi(api);
  }
}

async function main() {
  const protection = await runPartAProtection();
  const capacity = await runPartBCapacityAndCache();
  const report = {
    executedAt: new Date().toISOString(),
    environment: { database: 'hhrh_load', redisDb: 2, apiPort: 3010 },
    partAProtection: protection,
    partBCapacity: capacity,
  };
  const outPath = path.join(EVID_DIR, 'sprint2-v2-load-validation.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log('V2_LOAD_SAVED:', outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
