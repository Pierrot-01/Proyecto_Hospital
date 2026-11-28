/* global console */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const folder = resolve(root, 'documentacion_HRH/09-entrega-sprint-2/api-demo');
const collection = JSON.parse(readFileSync(resolve(folder, 'HRH-Sprint2.postman_collection.json'), 'utf8'));
const environment = JSON.parse(readFileSync(resolve(folder, 'HRH-local.postman_environment.json'), 'utf8'));
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
let requests = 0;
function visit(item) {
  for (const event of item.event || []) new AsyncFunction('pm', event.script.exec.join('\n'));
  if (item.request) requests++;
  for (const child of item.item || []) visit(child);
}
visit(collection);
for (const value of environment.values.filter((v) => /password|token|secret/i.test(v.key))) assert.equal(value.value, '');
const pre = new AsyncFunction('pm', collection.event[0].script.exec.join('\n'));
async function guardCase({base, method, path, allow = false, expectBlocked}) {
  let skipped = false; let csrfCalls = 0; let header;
  const values = {baseUrl: base, documentNumber: 'DEMO-ONLY', password: 'SYNTHETIC-TEST-ONLY'};
  const pm = {
    variables: {get: (k) => values[k], replaceIn: (s) => s.replace('{{baseUrl}}', base)},
    environment: {get: () => allow ? 'true' : 'false'},
    execution: {skipRequest: () => {skipped = true;}},
    request: {method, url: {toString: () => '{{baseUrl}}' + path}, headers: {upsert: (h) => {header = h;}}},
    sendRequest: async () => {csrfCalls++;return {code:200,json:()=>({csrfToken:'synthetic-csrf'})};},
  };
  try { await pre(pm); } catch (error) { if (!expectBlocked) throw error; }
  assert.equal(skipped, expectBlocked);
  if (expectBlocked) assert.equal(csrfCalls, 0);
  else if (method === 'POST') assert.equal(header.value, 'synthetic-csrf');
}
await guardCase({base:'https://example.com/api/v1',method:'GET',path:'/auth/csrf',expectBlocked:true});
await guardCase({base:'http://localhost:3010/api/v1',method:'POST',path:'/appointments',expectBlocked:true});
await guardCase({base:'http://localhost:3010/api/v1',method:'GET',path:'/auth/csrf',expectBlocked:false});
await guardCase({base:'http://localhost:3010/api/v1',method:'POST',path:'/auth/login',expectBlocked:false});
await guardCase({base:'http://localhost:3010/api/v1',method:'POST',path:'/appointments',allow:true,expectBlocked:false});
console.log(`${requests} peticiones: scripts válidos, entorno sin secretos y 5 comprobaciones de protección/CSRF aprobadas. Prueba aislada de scripts; no verifica el backend.`);
