import type Redis from 'ioredis';

/** Prefijo de las claves de caché de disponibilidad de citas. */
export const PREFIJO_CACHE_DISPONIBILIDAD = 'cache:availability:';

/**
 * Invalida la caché de disponibilidad con SCAN (por lotes) en lugar de KEYS: KEYS recorre
 * todas las claves de Redis de golpe y lo bloquea, algo inaceptable con mucha concurrencia.
 * Un fallo de Redis no revierte la operación de negocio que la llamó.
 */
export async function invalidarCacheDisponibilidad(redis?: Redis | null): Promise<void> {
  if (!redis) return;
  try {
    if (typeof redis.scan === 'function') {
      let cursor = '0';
      do {
        const [siguiente, claves] = await redis.scan(cursor, 'MATCH', `${PREFIJO_CACHE_DISPONIBILIDAD}*`, 'COUNT', 200);
        cursor = siguiente;
        if (claves.length > 0) await redis.del(...claves);
      } while (cursor !== '0');
    } else if (typeof redis.keys === 'function') {
      const claves = await redis.keys(`${PREFIJO_CACHE_DISPONIBILIDAD}*`);
      if (claves.length > 0) await redis.del(...claves);
    }
  } catch {
    // La caché vence sola en 60 s; no se revierte la operación por esto.
  }
}
