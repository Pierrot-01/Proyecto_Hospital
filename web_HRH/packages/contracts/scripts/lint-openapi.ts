import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const files = [
  resolve(here, '../openapi/auth-api.openapi.yaml'),
  resolve(here, '../openapi/diagnostics-api.openapi.yaml'),
];

const errors: string[] = [];
const methods = new Set(['get', 'post', 'put', 'patch', 'delete']);

for (const file of files) {
  const raw = readFileSync(file, 'utf8');
  const doc = YAML.parse(raw) as {
    openapi?: string;
    paths?: Record<string, Record<string, unknown>>;
    components?: { schemas?: Record<string, unknown> };
  };

  if (!doc.openapi?.startsWith('3.0.')) errors.push(`${file}: openapi debe ser 3.0.x`);
  if (!doc.paths) errors.push(`${file}: faltan paths`);

  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    const operations = Object.keys(item).filter((key) => methods.has(key));
    if (operations.length === 0) errors.push(`${file}: ruta sin operaciones: ${path}`);
    for (const method of operations) {
      const op = item[method] as { operationId?: string; responses?: Record<string, unknown> };
      if (!op.operationId) errors.push(`${file}: ${method.toUpperCase()} ${path} sin operationId`);
      if (!op.responses || Object.keys(op.responses).length === 0) {
        errors.push(`${file}: ${method.toUpperCase()} ${path} sin responses`);
      }
    }
  }

  const refs = [...raw.matchAll(/\$ref: '#\/components\/([A-Za-z]+)\/([A-Za-z0-9_]+)'/g)];
  for (const [, section, name] of refs) {
    const bucket = (doc.components as Record<string, Record<string, unknown>> | undefined)?.[
      section as string
    ];
    if (!bucket || !(name as string in bucket)) {
      errors.push(`${file}: $ref roto: components/${section}/${name}`);
    }
  }
}

if (errors.length > 0) {
  process.stderr.write(`${errors.join('\n')}\n`);
  process.exit(1);
}
process.stdout.write('openapi:lint OK\n');
