import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const apiSrc = path.join(root, 'web_HRH', 'apps', 'api', 'src');
const openapiDir = path.join(root, 'web_HRH', 'packages', 'contracts', 'openapi');

function walk(dir) {
  let res = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) res = res.concat(walk(p));
    else if (e.name.endsWith('.controller.ts')) res.push(p);
  }
  return res;
}

const controllers = walk(apiSrc);
const endpoints = [];
for (const file of controllers) {
  const txt = fs.readFileSync(file, 'utf8');
  const ctrlMatch = txt.match(/@Controller\(([^)]*)\)/);
  const base = ctrlMatch ? ctrlMatch[1].replace(/['"`\s]/g, '') : '';
  const regex = /@(Get|Post|Put|Patch|Delete)\(([^)]*)\)/g;
  let m;
  while ((m = regex.exec(txt)) !== null) {
    const method = m[1].toUpperCase();
    const sub = m[2].replace(/['"`\s]/g, '');
    const full = ('/api/v1/' + [base, sub].filter(Boolean).join('/')).replace(/\/+/g, '/');
    endpoints.push({
      method,
      path: full,
      module: path.relative(path.join(apiSrc, 'modules'), file).split(path.sep)[0],
      file: path.relative(apiSrc, file).replace(/\\/g, '/'),
    });
  }
}

const openapiFiles = fs
  .readdirSync(openapiDir)
  .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
  .map((f) => path.join(openapiDir, f));

function normPath(p) {
  return p.replace(/^\/api\/v1/, '').replace(/\{[^}]+\}/g, ':param').replace(/:[A-Za-z0-9_]+/g, ':param');
}

const documented = new Map();
for (const f of openapiFiles) {
  const txt = fs.readFileSync(f, 'utf8');
  const lines = txt.split(/\r?\n/);
  let curPath = null;
  for (const line of lines) {
    const pm = line.match(/^  (\/[^:]+):\s*$/);
    if (pm) {
      curPath = normPath(pm[1]);
      continue;
    }
    const mm = line.match(/^    (get|post|put|patch|delete):\s*$/);
    if (mm && curPath) {
      documented.set(`${mm[1].toUpperCase()} ${curPath}`, path.basename(f));
    }
  }
}

const matched = [];
const missing = [];
for (const e of endpoints) {
  const key = `${e.method} ${normPath(e.path)}`;
  const docFile = documented.get(key);
  if (docFile) {
    matched.push({ ...e, openapi: docFile });
  } else {
    missing.push(e);
  }
}

const deliveredEndpoints = endpoints.filter((e) => e.module !== 'rag');
const deliveredMatched = matched.filter((e) => e.module !== 'rag');
const deliveredMissing = missing.filter((e) => e.module !== 'rag');

const summary = {
  generatedAt: new Date().toISOString(),
  controllersCount: controllers.length,
  implementedEndpointsGlobal: endpoints.length,
  deliveredScopeEndpoints: deliveredEndpoints.length,
  pendingRagEndpoints: endpoints.length - deliveredEndpoints.length,
  openApiFiles: openapiFiles.map((f) => path.basename(f)),
  openApiOperations: documented.size,
  deliveredMatchedCount: deliveredMatched.length,
  deliveredMissingCount: deliveredMissing.length,
  deliveredCoveragePercent: Number(((deliveredMatched.length / deliveredEndpoints.length) * 100).toFixed(1)),
  globalMatchedCount: matched.length,
  globalMissingCount: missing.length,
  globalCoveragePercent: Number(((matched.length / endpoints.length) * 100).toFixed(1)),
  byModule: {},
  matched,
  missing,
};

for (const e of endpoints) {
  const mod = e.module || 'shared';
  if (!summary.byModule[mod]) summary.byModule[mod] = { implemented: 0, documented: 0, missing: 0 };
  summary.byModule[mod].implemented++;
  if (matched.some((m) => m.method === e.method && m.path === e.path)) summary.byModule[mod].documented++;
  else summary.byModule[mod].missing++;
}

const outPath = path.join(root, 'documentacion_HRH', '09-entrega-sprint-2', 'evidencias', 'openapi-audit.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));

console.log(`Delivered Scope (excl. RAG): ${summary.deliveredMatchedCount}/${summary.deliveredScopeEndpoints} (${summary.deliveredCoveragePercent}%) | Global (incl. RAG): ${summary.globalMatchedCount}/${summary.implementedEndpointsGlobal} (${summary.globalCoveragePercent}%)`);
console.log('By module:', JSON.stringify(summary.byModule));
for (const m of missing) {
  console.log(`  MISSING [${m.module}]: ${m.method} ${m.path}`);
}
