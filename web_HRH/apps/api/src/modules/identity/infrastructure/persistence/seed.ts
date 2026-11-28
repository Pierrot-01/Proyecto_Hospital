import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { cargarEnv } from '../../../../shared/config/load-env';

const here = __dirname;

async function main(): Promise<void> {
  cargarEnv();
  const connectionString = process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Falta DATABASE_ADMIN_URL o DATABASE_URL para ejecutar el seed.');
  }

  const sql = readFileSync(resolve(here, 'migrations/0006_seed_roles_permissions.sql'), 'utf8');
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');

    const roles = await client.query<{ total: string }>('SELECT count(*)::text AS total FROM roles');
    const permisos = await client.query<{ total: string }>(
      'SELECT count(*)::text AS total FROM permissions',
    );
    const matriz = await client.query<{ total: string }>(
      'SELECT count(*)::text AS total FROM role_permissions',
    );
    process.stdout.write(
      `Seed idempotente aplicado: roles=${roles.rows[0]?.total}, ` +
        `permisos=${permisos.rows[0]?.total}, matriz=${matriz.rows[0]?.total}\n`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
