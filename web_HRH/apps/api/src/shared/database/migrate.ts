import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Client } from 'pg';
import { cargarEnv } from '../config/load-env';

export interface RegistroMigracion {
  name: string;
}

export interface ArchivoMigracion {
  nombre: string;
  rutaCompleta: string;
}

export interface MigracionesResultado {
  aplicadas: string[];
  omitidas: string[];
}

export interface ClienteSqlMinimo {
  query<T = unknown>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export async function asegurarRolAplicacion(client: ClienteSqlMinimo): Promise<void> {
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hhrh_app') THEN
        CREATE ROLE hhrh_app LOGIN PASSWORD 'hhrh_dev_password';
      END IF;
    END
    $$;
  `);
  const db = await client.query<{ current_database: string }>('SELECT current_database()');
  const nombre = db.rows[0]?.current_database;
  if (nombre) {
    await client.query(`GRANT CONNECT ON DATABASE "${nombre}" TO hhrh_app;`);
  }
  await client.query('GRANT USAGE ON SCHEMA public TO hhrh_app;');
  await client.query(
    'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO hhrh_app;',
  );
  await client.query(
    'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO hhrh_app;',
  );
}

export function obtenerMigracionesOrdenadas(baseDir?: string): ArchivoMigracion[] {
  const rootModulesDir = baseDir ?? resolve(__dirname, '../../modules');
  const archivos: ArchivoMigracion[] = [];

  if (existsSync(rootModulesDir)) {
    const modulos = readdirSync(rootModulesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    for (const modulo of modulos) {
      const dirMigraciones = join(rootModulesDir, modulo, 'infrastructure', 'persistence', 'migrations');
      if (existsSync(dirMigraciones)) {
        const sqlFiles = readdirSync(dirMigraciones)
          .filter((file) => file.endsWith('.sql'));

        for (const sqlFile of sqlFiles) {
          archivos.push({
            nombre: sqlFile,
            rutaCompleta: join(dirMigraciones, sqlFile),
          });
        }
      }
    }
  }

  // Orden estricto por prefijo numérico / nombre lexicográfico (0001, 0002, ..., 0012)
  archivos.sort((a, b) => a.nombre.localeCompare(b.nombre));
  return archivos;
}

export async function aplicarMigraciones(
  client: ClienteSqlMinimo,
  opciones?: { baseDir?: string; logger?: (msg: string) => void },
): Promise<MigracionesResultado> {
  const log = opciones?.logger ?? ((msg: string) => process.stdout.write(msg));
  await client.query('SELECT pg_advisory_lock(748291);');
  try {
    await asegurarRolAplicacion(client);
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        name varchar(255) PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    const aplicadasDb = await client.query<RegistroMigracion>('SELECT name FROM _migrations');
    const conjunto = new Set(aplicadasDb.rows.map((fila) => fila.name));
    const migraciones = obtenerMigracionesOrdenadas(opciones?.baseDir);

    const aplicadas: string[] = [];
    const omitidas: string[] = [];

    for (const migracion of migraciones) {
      if (conjunto.has(migracion.nombre)) {
        log(`= ${migracion.nombre} (ya aplicada)\n`);
        omitidas.push(migracion.nombre);
        continue;
      }
      const sql = readFileSync(migracion.rutaCompleta, 'utf8');
      log(`+ ${migracion.nombre} (${migracion.rutaCompleta})\n`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO _migrations (name) VALUES ($1)', [migracion.nombre]);
        await client.query('COMMIT');
        aplicadas.push(migracion.nombre);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Falló la migración ${migracion.nombre}: ${(error as Error).message}`);
      }
    }

    log('Migraciones unificadas aplicadas correctamente.\n');
    return { aplicadas, omitidas };
  } finally {
    await client.query('SELECT pg_advisory_unlock(748291);').catch(() => undefined);
  }
}

export async function ejecutarMigraciones(
  opciones?: { baseDir?: string; logger?: (msg: string) => void },
): Promise<MigracionesResultado> {
  cargarEnv();
  const connectionString = process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Falta DATABASE_ADMIN_URL o DATABASE_URL para ejecutar migraciones.');
  }

  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await aplicarMigraciones(client, opciones);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  ejecutarMigraciones().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
