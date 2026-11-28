/* global console, process */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const require = createRequire(import.meta.url);
const swagger = dirname(require.resolve('swagger-ui-dist/package.json'));
const routes = new Map([
  ['/', [resolve(here, 'index.html'), 'text/html; charset=utf-8']],
  ['/init.js', [resolve(here, 'init.js'), 'text/javascript; charset=utf-8']],
  ['/swagger-ui.css', [resolve(swagger, 'swagger-ui.css'), 'text/css']],
  ['/swagger-ui-bundle.js', [resolve(swagger, 'swagger-ui-bundle.js'), 'text/javascript']],
  ['/swagger-ui-standalone-preset.js', [resolve(swagger, 'swagger-ui-standalone-preset.js'), 'text/javascript']],
]);
for (const name of ['auth', 'appointments', 'diagnostics']) {
  routes.set(`/openapi/${name}.yaml`, [resolve(root, `web_HRH/packages/contracts/openapi/${name}-api.openapi.yaml`), 'application/yaml; charset=utf-8']);
}
const port = Number(process.env.SWAGGER_PORT || 8088);
const server = createServer(async (req, res) => {
  const route = routes.get(new URL(req.url, 'http://localhost').pathname);
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
  if (!route) { res.writeHead(404); res.end('Not found'); return; }
  try {
    const data = await readFile(route[0]);
    res.writeHead(200, {
      'Content-Type': route[1], 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch { res.writeHead(500); res.end('No se pudo leer el recurso local.'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Swagger HRH: http://127.0.0.1:${port} (documentación; operaciones en Postman)`));
server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });

