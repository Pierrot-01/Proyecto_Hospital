import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { cargarEnv } from '../../../src/shared/config/load-env';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;

export interface UsuarioDePrueba {
  id: string;
  documento: string;
  password: string;
}

export interface OpcionesUsuario {
  rol?: string;
  estado?: 'ACTIVO' | 'INACTIVO' | 'BLOQUEADO';
  password?: string;
  email?: string | null;
}

export const BASES_DE_PRUEBA_AUTORIZADAS = new Set<string>(['hhrh_test']);
export const HOSTS_DE_PRUEBA_AUTORIZADOS = new Set<string>(['localhost', '127.0.0.1', '::1']);
export const PUERTOS_DE_PRUEBA_AUTORIZADOS = new Set<number>([5432]);

export const PARAMETROS_MODIFICADORES_DESTINO = new Set<string>([
  'host',
  'port',
  'database',
  'dbname',
  'sslhost',
  'hostaddr',
  'socket',
]);

export interface DestinoBaseDatos {
  protocol: string;
  host: string;
  port: number;
  database: string;
}

export function normalizarHost(host: string): string {
  const h = host.toLowerCase().trim();
  if (h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]') {
    return 'localhost';
  }
  return h;
}

export function parsearDestinoBaseDatos(urlStr?: string): DestinoBaseDatos {
  if (!urlStr || typeof urlStr !== 'string' || urlStr.trim() === '') {
    throw new Error('La URL de base de datos no está definida o está vacía.');
  }

  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    // IMPORTANTE: Nunca imprimir urlStr en el mensaje para evitar filtrar credenciales/passwords
    throw new Error('Formato de URL de base de datos inválido.');
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'postgresql:' && protocol !== 'postgres:') {
    throw new Error(
      `Protocolo de base de datos no soportado: '${protocol}'. Debe ser 'postgresql:' o 'postgres:'.`,
    );
  }

  if (!parsed.hostname) {
    throw new Error('Formato de URL de base de datos inválido.');
  }

  // 1. Detección y rechazo inmediato de parámetros de consulta que intenten sobreescribir el destino efectivo
  for (const [key] of parsed.searchParams) {
    if (PARAMETROS_MODIFICADORES_DESTINO.has(key.toLowerCase())) {
      throw new Error(
        `Aislamiento de pruebas rechazado: La URL contiene el parámetro no permitido '${key}' que intenta alterar el destino de conexión.`,
      );
    }
  }

  const database = parsed.pathname.replace(/^\/+/, '').split('?')[0];
  if (!database) {
    throw new Error('La URL de base de datos no especifica una base de datos.');
  }

  const host = normalizarHost(parsed.hostname);
  const port = parsed.port ? parseInt(parsed.port, 10) : 5432;

  if (isNaN(port) || port <= 0 || port > 65535) {
    throw new Error('El puerto de la URL de base de datos es inválido.');
  }

  // 2. Validación de configuración efectiva utilizada por el cliente pg (sin conectar)
  try {
    const clientProbe = new Client({ connectionString: urlStr }) as unknown as {
      connectionParameters?: { host?: string; port?: number | string; database?: string };
    };
    const connParams = clientProbe.connectionParameters ?? {};
    const effectiveHost = normalizarHost(connParams.host || host);
    const effectivePort = connParams.port
      ? Number(connParams.port)
      : port;
    const effectiveDb = connParams.database || database;

    if (effectiveHost !== host || effectivePort !== port || effectiveDb !== database) {
      throw new Error(
        'Aislamiento de pruebas rechazado: Se detectó una discrepancia entre la URL y la configuración efectiva de pg.',
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('Aislamiento de pruebas rechazado')) {
      throw error;
    }
    // Si Client falla al analizar por formato inválido, preservar mensaje de formato sin filtrar datos
    throw new Error('Formato de URL de base de datos inválido.');
  }

  return {
    protocol,
    host,
    port,
    database,
  };
}

export function extraerNombreBaseDatos(urlStr: string): string {
  const destino = parsearDestinoBaseDatos(urlStr);
  return destino.database;
}

export function validarAislamientoBaseDatos(
  adminUrlStr?: string,
  appUrlStr?: string,
): { database: string; host: string; port: number } {
  if (!adminUrlStr) {
    throw new Error(
      'Aislamiento de pruebas rechazado: DATABASE_ADMIN_URL no está definida. Se exige configuración explícita.',
    );
  }
  if (!appUrlStr) {
    throw new Error(
      'Aislamiento de pruebas rechazado: DATABASE_URL no está definida. Se exige configuración explícita.',
    );
  }

  const adminDest = parsearDestinoBaseDatos(adminUrlStr);
  const appDest = parsearDestinoBaseDatos(appUrlStr);

  // Validación de hosts autorizados
  if (!HOSTS_DE_PRUEBA_AUTORIZADOS.has(adminDest.host)) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Host '${adminDest.host}' no está autorizado para pruebas.`,
    );
  }
  if (!HOSTS_DE_PRUEBA_AUTORIZADOS.has(appDest.host)) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Host '${appDest.host}' no está autorizado para pruebas.`,
    );
  }

  // Validación de puertos autorizados
  if (!PUERTOS_DE_PRUEBA_AUTORIZADOS.has(adminDest.port)) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Puerto ${adminDest.port} no está autorizado para pruebas.`,
    );
  }
  if (!PUERTOS_DE_PRUEBA_AUTORIZADOS.has(appDest.port)) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Puerto ${appDest.port} no está autorizado para pruebas.`,
    );
  }

  // Validación de bases autorizadas
  if (!BASES_DE_PRUEBA_AUTORIZADAS.has(adminDest.database.toLowerCase())) {
    throw new Error(
      `Aislamiento de pruebas rechazado: '${adminDest.database}' no es una base de datos de pruebas autorizada. Lista autorizada: ${Array.from(BASES_DE_PRUEBA_AUTORIZADAS).join(', ')}.`,
    );
  }
  if (!BASES_DE_PRUEBA_AUTORIZADAS.has(appDest.database.toLowerCase())) {
    throw new Error(
      `Aislamiento de pruebas rechazado: '${appDest.database}' no es una base de datos de pruebas autorizada. Lista autorizada: ${Array.from(BASES_DE_PRUEBA_AUTORIZADAS).join(', ')}.`,
    );
  }

  if (adminDest.host !== appDest.host) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Discrepancia de host entre conexiones. DATABASE_ADMIN_URL apunta a host '${adminDest.host}' pero DATABASE_URL apunta a '${appDest.host}'.`,
    );
  }

  if (adminDest.port !== appDest.port) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Discrepancia de puerto entre conexiones. DATABASE_ADMIN_URL apunta al puerto ${adminDest.port} pero DATABASE_URL apunta a ${appDest.port}.`,
    );
  }

  if (adminDest.database !== appDest.database) {
    throw new Error(
      `Aislamiento de pruebas rechazado: DATABASE_ADMIN_URL apunta a '${adminDest.database}' pero DATABASE_URL apunta a '${appDest.database}'. Ambas conexiones deben apuntar a la misma base de pruebas.`,
    );
  }

  return { database: adminDest.database, host: adminDest.host, port: adminDest.port };
}

export function conexionAdmin(): Client {
  cargarEnv();
  const adminUrl = process.env.DATABASE_ADMIN_URL;
  const appUrl = process.env.DATABASE_URL;
  validarAislamientoBaseDatos(adminUrl, appUrl);
  return new Client({ connectionString: adminUrl });
}

export async function crearUsuarioDePrueba(
  db: Client,
  opciones: OpcionesUsuario = {},
): Promise<UsuarioDePrueba> {
  const documento = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
  const password = opciones.password ?? 'Ab3$xyZ9!qR2';
  const hash = await argon2.hash(password, ARGON2_OPTIONS);
  const id = randomUUID();
  const email =
    opciones.email === undefined ? `prueba-${documento}@hospital-las-mercedes.test` : opciones.email;

  await db.query(
    `INSERT INTO users (
       id, document_type, document_number, first_name, last_name, email,
       password_hash, status, password_changed_at
     ) VALUES ($1, 'DNI', $2, 'Prueba', 'Integración', $3, $4, $5, now())`,
    [id, documento, email, hash, opciones.estado ?? 'ACTIVO'],
  );
  await db.query(`INSERT INTO user_roles (user_id, role_code) VALUES ($1, $2)`, [
    id,
    opciones.rol ?? 'PACIENTE',
  ]);

  return { id, documento, password };
}

export async function eliminarUsuario(db: Client, id: string): Promise<void> {
  await db.query('DELETE FROM outbox WHERE payload->>\'usuario_id\' = $1', [id]);
  await db.query('DELETE FROM users WHERE id = $1', [id]);
}
