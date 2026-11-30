import argon2 from 'argon2';
import { Client } from 'pg';
import { z } from 'zod';
import { PoliticaPassword } from '../../domain/value-objects/politica-password';
import { cargarEnv } from '../../../../shared/config/load-env';

const BootstrapEnvSchema = z.object({
  BOOTSTRAP_ADMIN_DOCUMENT_TYPE: z.enum(['DNI', 'CE', 'PASAPORTE']).default('DNI'),
  BOOTSTRAP_ADMIN_DOCUMENT_NUMBER: z.string().min(6).max(20),
  BOOTSTRAP_ADMIN_FIRST_NAME: z.string().min(1).max(120),
  BOOTSTRAP_ADMIN_LAST_NAME: z.string().min(1).max(120),
  BOOTSTRAP_ADMIN_EMAIL: z.string().email().max(254),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(12).max(128),
});

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;

async function main(): Promise<void> {
  cargarEnv();
  const parsed = BootstrapEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Variables BOOTSTRAP_ADMIN_* inválidas: ${parsed.error.issues
        .map((issue) => issue.path.join('.'))
        .join(', ')}`,
    );
  }
  const env = parsed.data;

  const politica = new PoliticaPassword();
  politica.exigirValida(env.BOOTSTRAP_ADMIN_PASSWORD);

  const connectionString = process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Falta DATABASE_ADMIN_URL o DATABASE_URL para crear el administrador.');
  }

  const passwordHash = await argon2.hash(env.BOOTSTRAP_ADMIN_PASSWORD, ARGON2_OPTIONS);
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');

    const existente = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE document_type = $1 AND document_number = $2 FOR UPDATE`,
      [env.BOOTSTRAP_ADMIN_DOCUMENT_TYPE, env.BOOTSTRAP_ADMIN_DOCUMENT_NUMBER.toUpperCase()],
    );

    let userId = existente.rows[0]?.id;
    if (userId && process.env.NODE_ENV === 'production') {
      // En producción no se restablece la contraseña ni se desbloquea una cuenta existente.
      process.stdout.write('Administrador existente conservado sin cambios (producción).\n');
    } else if (userId) {
      await client.query(
        `UPDATE users
            SET password_hash = $2,
                status = 'ACTIVO',
                failed_attempts = 0,
                last_failed_at = NULL,
                locked_until = NULL,
                password_changed_at = now(),
                updated_at = now(),
                version = version + 1
          WHERE id = $1`,
        [userId, passwordHash],
      );
      process.stdout.write('Administrador existente actualizado.\n');
    } else {
      const creado = await client.query<{ id: string }>(
        `INSERT INTO users (
           document_type, document_number, first_name, last_name, email,
           password_hash, status, password_changed_at
         ) VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVO', now())
         RETURNING id`,
        [
          env.BOOTSTRAP_ADMIN_DOCUMENT_TYPE,
          env.BOOTSTRAP_ADMIN_DOCUMENT_NUMBER.toUpperCase(),
          env.BOOTSTRAP_ADMIN_FIRST_NAME,
          env.BOOTSTRAP_ADMIN_LAST_NAME,
          env.BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
          passwordHash,
        ],
      );
      userId = creado.rows[0]?.id;
      process.stdout.write('Administrador creado.\n');
    }

    if (!userId) {
      throw new Error('No se pudo determinar el usuario administrador.');
    }

    await client.query(
      `INSERT INTO user_roles (user_id, role_code)
       VALUES ($1, 'ADMINISTRADOR')
       ON CONFLICT (user_id, role_code) DO NOTHING`,
      [userId],
    );

    await client.query('COMMIT');
    process.stdout.write(`Bootstrap administrador listo (user_id=${userId}).\n`);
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
