/* global console */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const require = createRequire(resolve(root, 'web_HRH/packages/contracts/package.json'));
const YAML = require('yaml');
const output = resolve(root, 'documentacion_HRH/09-entrega-sprint-2/api-demo');
const methods = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
const variables = new Map([
  ['baseUrl', 'http://localhost:3010/api/v1'],
  ['allowMutations', 'false'], ['isolatedEnvironmentConfirmed', 'false'],
  ['documentType', 'DNI'], ['documentNumber', ''], ['password', ''],
]);
const variable = (name) => { if (!variables.has(name)) variables.set(name, ''); return `{{${name}}}`; };
const event = (listen, code) => ({ listen, script: { type: 'text/javascript', exec: code.split('\n') } });
const preRequest = String.raw`const base = pm.variables.replaceIn('{{baseUrl}}').replace(/\/$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1):[0-9]+\/api\/v1$/.test(base)) {
  pm.execution.skipRequest(); throw new Error('Solo se permiten APIs locales con puerto explícito.');
}
const method = pm.request.method;
const url = pm.variables.replaceIn(pm.request.url.toString());
const sessionAction = /\/auth\/(login|logout|refresh)$/.test(url);
const mutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
if (/\/auth\/login$/.test(url) && (!pm.variables.get('documentNumber') || !pm.variables.get('password'))) {
  pm.execution.skipRequest(); throw new Error('Completa documentNumber y password localmente antes del login.');
}
if (mutation && !sessionAction && (pm.environment.get('allowMutations') !== 'true' || pm.environment.get('isolatedEnvironmentConfirmed') !== 'true')) {
  pm.execution.skipRequest(); throw new Error('Operación bloqueada: confirmar entorno aislado y allowMutations en el entorno local.');
}
if (url.includes('{{') || url.includes('}}')) {
  pm.execution.skipRequest(); throw new Error('Completa las variables de ruta antes de enviar.');
}
if (mutation) {
  const response = await pm.sendRequest({url: base + '/auth/csrf', method: 'GET'});
  if (response.code !== 200 || !response.json().csrfToken) {
    pm.execution.skipRequest(); throw new Error('No se obtuvo CSRF; no se envió la operación.');
  }
  pm.request.headers.upsert({key: 'X-CSRF-Token', value: response.json().csrfToken});
}`;

function dereference(doc, value) {
  if (!value?.$ref) return value || {};
  if (!value.$ref.startsWith('#/')) throw new Error(`Referencia externa no soportada: ${value.$ref}`);
  return value.$ref.slice(2).split('/').reduce((v, key) => v[key.replaceAll('~1', '/').replaceAll('~0', '~')], doc);
}
function sample(doc, input, field, depth = 0) {
  if (depth > 8) throw new Error('Esquema recursivo: requiere ejemplo explícito');
  const s = dereference(doc, input);
  if (s.example !== undefined && !/password|token|secret/i.test(field)) return s.example;
  if (s.allOf) return Object.assign({}, ...s.allOf.map((part) => sample(doc, part, field, depth + 1)));
  if (s.oneOf || s.anyOf) return sample(doc, (s.oneOf || s.anyOf)[0], field, depth + 1);
  if (s.properties) return Object.fromEntries(Object.entries(s.properties)
    .filter(([key, value]) => !value.readOnly && (s.required || []).includes(key))
    .map(([key, value]) => [key, sample(doc, value, key, depth + 1)]));
  if (s.type === 'array') return [sample(doc, s.items, field, depth + 1)];
  if (s.enum) return s.enum[0];
  if (s.type === 'integer' || s.type === 'number') return s.minimum ?? 1;
  if (s.type === 'boolean') return false;
  return variable(field);
}
let total = 0;
const groups = [];
for (const name of ['auth', 'appointments', 'diagnostics']) {
  const doc = YAML.parse(readFileSync(resolve(root, `web_HRH/packages/contracts/openapi/${name}-api.openapi.yaml`), 'utf8'));
  const items = [];
  for (const [path, pathItem] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(pathItem)) {
      if (!methods.has(method)) continue;
      total++;
      const parameters = [...(pathItem.parameters || []), ...(op.parameters || [])].map((p) => dereference(doc, p));
      const requestPath = path.replace(/\{([^}]+)\}/g, (_, key) => variable(key === 'id' ? `${op.operationId}_id` : key));
      const query = parameters.filter((p) => p.in === 'query').map((p) => ({
        key: p.name, value: variable(p.name), disabled: !p.required,
        description: p.description || (p.required ? 'Obligatorio' : 'Opcional: habilitar después de completar'),
      }));
      const success = Object.keys(op.responses).filter((code) => /^2\d\d$/.test(code)).map(Number);
      const request = {
        method: method.toUpperCase(), header: [{ key: 'Accept', value: 'application/json, application/problem+json' }],
        url: { raw: '{{baseUrl}}' + requestPath, host: ['{{baseUrl}}'], path: requestPath.slice(1).split('/'), query },
        description: `${op.summary || ''}\n\n${op.description || ''}\n\nContrato: ${name}-api.openapi.yaml · ${op.operationId || ''}. Completa variables y cuerpo con datos del entorno aislado. Los ejemplos no son fixtures provisionados. Usa el rol que exige la API.`,
      };
      const body = dereference(doc, op.requestBody);
      if (body.content?.['application/json']) {
        const example = sample(doc, body.content['application/json'].schema, 'body');
        request.header.push({ key: 'Content-Type', value: 'application/json' });
        request.body = { mode: 'raw', raw: JSON.stringify(example, null, 2), options: { raw: { language: 'json' } } };
      } else if (body.content?.['multipart/form-data']) {
        const schema = dereference(doc, body.content['multipart/form-data'].schema);
        request.body = { mode: 'formdata', formdata: Object.entries(schema.properties || {}).map(([key, value]) => {
          const s = dereference(doc, value);
          const binary = s.format === 'binary' || (s.type === 'array' && dereference(doc, s.items).format === 'binary');
          return binary ? { key, type: 'file', src: [], description: 'Selecciona archivo local DEMO válido; se envía como multipart.', disabled: !(schema.required || []).includes(key) }
            : { key, type: 'text', value: String(sample(doc, s, key)), disabled: !(schema.required || []).includes(key) };
        }) };
      }
      const pathVariables = [...requestPath.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1]);
      items.push({ name: `${method.toUpperCase()} ${path} — ${op.summary || op.operationId}`, request, response: [], event: [
        event('prerequest', `for (const key of ${JSON.stringify(pathVariables)}) { if (!pm.variables.get(key)) { pm.execution.skipRequest(); throw new Error('Completa la variable de ruta: ' + key); } }`),
        event('test', `pm.test('Estado exitoso documentado', () => pm.expect(pm.response.code).to.be.oneOf(${JSON.stringify(success)}));\nif (pm.response.code >= 400) { pm.test('Error Problem Details', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('application/problem+json')); }`),
      ] });
    }
  }
  groups.push({ name: `${name} · Catálogo (ejecución individual por rol)`, item: items });
}
function readRequest(name, path, code, tests = '') {
  return { name, request: { method: 'GET', header: [], url: '{{baseUrl}}' + path }, event: [event('test', `pm.test('HTTP ${code}', () => pm.response.to.have.status(${code}));\n${tests}`)] };
}
const smoke = { name: '00 · Lectura pública (sin credenciales)', item: [
  readRequest('01 · Obtener CSRF', '/auth/csrf', 200, "pm.test('Token CSRF y vencimiento presentes', () => {const body=pm.response.json();pm.expect(body.csrfToken).to.be.a('string').and.not.empty;pm.expect(body.expiresAt).to.be.a('string');});"),
  readRequest('02 · Validación: fecha inválida', '/availability?dateFrom=fecha-invalida&dateTo=fecha-invalida', 422, "pm.test('Error estructurado', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('application/problem+json'));")
] };
const collection = {
  info: { name: 'HRH · Sprint 2 · API', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json', description: `Generada desde ${total} operaciones OpenAPI. Catálogo para ejecución individual, NO ejecutar completo: requiere varios roles e IDs. Usa primero la carpeta de lectura pública. Las mutaciones requieren confirmación explícita del entorno aislado. Cookies gestionadas por Postman; CSRF se obtiene antes de cada mutación.` },
  event: [event('prerequest', preRequest)],
  item: [smoke, ...groups],
};
const environment = {
  name: 'HRH · LOCAL AISLADO · completar antes de escribir',
  values: [...variables].map(([key, value]) => ({key, value, enabled: true, type: /password|token|secret/i.test(key) ? 'secret' : 'default'})),
  _postman_variable_scope: 'environment',
};
mkdirSync(output, {recursive: true});
writeFileSync(resolve(output, 'HRH-Sprint2.postman_collection.json'), JSON.stringify(collection, null, 2) + '\n');
writeFileSync(resolve(output, 'HRH-local.postman_environment.json'), JSON.stringify(environment, null, 2) + '\n');
console.log(`Postman generado: ${total} operaciones de contrato + ${smoke.item.length} comprobaciones públicas. Sin secretos.`);
