export const REDIS_HOSTS_AUTORIZADOS = new Set<string>(['localhost', '127.0.0.1', '::1']);
export const REDIS_PUERTOS_AUTORIZADOS = new Set<number>([6379]);
export const REDIS_DB_INDEX_PRUEBAS_AUTORIZADOS = new Set<number>([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
]);

export interface DestinoRedis {
  protocol: string;
  host: string;
  port: number;
  dbIndex: number;
}

export function validarAislamientoRedis(redisUrlStr?: string): DestinoRedis {
  if (!redisUrlStr || typeof redisUrlStr !== 'string' || redisUrlStr.trim() === '') {
    throw new Error('Aislamiento de pruebas rechazado: REDIS_URL no está definida o está vacía.');
  }

  let parsed: URL;
  try {
    parsed = new URL(redisUrlStr);
  } catch {
    throw new Error('Aislamiento de pruebas rechazado: Formato de REDIS_URL inválido.');
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'redis:' && protocol !== 'rediss:') {
    throw new Error(
      `Aislamiento de pruebas rechazado: Protocolo Redis no soportado: '${protocol}'. Debe ser 'redis:' o 'rediss:'.`,
    );
  }

  // Detección de query parameters no permitidos que intenten alterar destino o base
  for (const [key] of parsed.searchParams) {
    if (['db', 'database', 'host', 'port'].includes(key.toLowerCase())) {
      throw new Error(
        `Aislamiento de pruebas rechazado: REDIS_URL contiene el parámetro no permitido '${key}'.`,
      );
    }
  }

  const rawHost = parsed.hostname.toLowerCase().trim();
  const host =
    rawHost === '127.0.0.1' || rawHost === 'localhost' || rawHost === '::1'
      ? 'localhost'
      : rawHost;

  if (!REDIS_HOSTS_AUTORIZADOS.has(host)) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Host Redis '${host}' no está autorizado para pruebas.`,
    );
  }

  const port = parsed.port ? parseInt(parsed.port, 10) : 6379;
  if (!REDIS_PUERTOS_AUTORIZADOS.has(port)) {
    throw new Error(
      `Aislamiento de pruebas rechazado: Puerto Redis ${port} no está autorizado para pruebas.`,
    );
  }

  // En URLs tipo redis://host:port/N el pathname especifica la base de datos lógica N
  const dbPath = parsed.pathname.replace(/^\/+/, '').split('?')[0];
  if (!dbPath) {
    throw new Error(
      'Aislamiento de pruebas rechazado: REDIS_URL no especifica una base de datos lógica dedicada para pruebas (ejemplo: redis://localhost:6379/1). La omisión de base apunta a la base de desarrollo (DB 0).',
    );
  }

  const dbIndex = parseInt(dbPath, 10);
  if (isNaN(dbIndex) || dbIndex < 0) {
    throw new Error(
      'Aislamiento de pruebas rechazado: El índice de base de datos Redis es inválido.',
    );
  }

  if (dbIndex === 0) {
    throw new Error(
      'Aislamiento de pruebas rechazado: REDIS_URL apunta a la base 0 (desarrollo/producción). Las pruebas exigen una base Redis dedicada (ejemplo: DB 1).',
    );
  }

  if (!REDIS_DB_INDEX_PRUEBAS_AUTORIZADOS.has(dbIndex)) {
    throw new Error(
      `Aislamiento de pruebas rechazado: La base Redis ${dbIndex} no está en el rango de pruebas autorizadas.`,
    );
  }

  return {
    protocol,
    host,
    port,
    dbIndex,
  };
}
