/* global process, console */
// Genera versiones precomprimidas (Brotli y gzip) de los archivos de dist/assets.
// El servidor (@fastify/static con preCompressed) las entrega según Accept-Encoding,
// sin gastar CPU en comprimir en cada petición.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const dir = join(process.cwd(), 'dist', 'assets');
const archivos = (await readdir(dir)).filter((f) => /\.(js|css|svg|json)$/.test(f));
let antes = 0;
let despues = 0;
for (const f of archivos) {
  const ruta = join(dir, f);
  const datos = await readFile(ruta);
  const br = brotliCompressSync(datos, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
  await writeFile(`${ruta}.br`, br);
  await writeFile(`${ruta}.gz`, gzipSync(datos, { level: 9 }));
  antes += datos.length;
  despues += br.length;
}
console.log(`Estáticos comprimidos: ${archivos.length} archivos, ${(antes / 1024).toFixed(0)} KB → ${(despues / 1024).toFixed(0)} KB con Brotli.`);
