import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { crearAppDePrueba, integracionActiva } from './helpers/app';
import { REDIS } from '../../src/shared/redis/redis.module';
import { REVOCATION_LIST } from '../../src/modules/identity/application/ports/tokens';
import type { RevocationList } from '../../src/modules/identity/application/ports/revocation-list.port';

const suite = integracionActiva ? describe : describe.skip;

suite('Integración: Aislamiento Real de Redis en Base Dedicada de Pruebas (A3)', () => {
  let app: NestFastifyApplication;
  let redisApp: Redis; // Conectado a DB 1 (pruebas)
  let redisDev: Redis; // Conectado a DB 0 (simulando desarrollo / base ajena)
  let revocationList: RevocationList;

  let claveDevExterna: string;
  let valorDevExterno: string;
  let claveCreadaPorEstaEjecucion = false;

  beforeAll(async () => {
    // 1. Generar clave única con UUID aleatorio para evitar colisiones y no usar claves estáticas
    const runId = randomUUID();
    claveDevExterna = `hhrh:test:isolation:${runId}`;
    valorDevExterno = `VALOR_TEST_AISLAMIENTO_${runId}`;

    // 2. Conectar a Redis DB 0 e insertar la clave de prueba con NX y TTL explícito de 60s
    redisDev = new Redis('redis://localhost:6379/0');
    const setRes = await redisDev.set(claveDevExterna, valorDevExterno, 'EX', 60, 'NX');
    if (setRes === 'OK') {
      claveCreadaPorEstaEjecucion = true;
    }

    // 3. Inicializar la aplicación de prueba (validando aislamiento automático a DB 1)
    app = await crearAppDePrueba();
    redisApp = app.get<Redis>(REDIS);
    revocationList = app.get<RevocationList>(REVOCATION_LIST);
  });

  afterAll(async () => {
    // Limpieza puntual y segura: únicamente si fue creada por esta ejecución
    // Sin FLUSHALL, FLUSHDB ni borrados por patrón masivo
    try {
      if (redisDev && claveCreadaPorEstaEjecucion) {
        await redisDev.del(claveDevExterna);
      }
    } finally {
      if (redisDev) {
        await redisDev.quit();
      }
      if (app) {
        await app.close();
      }
    }
  });

  it('opera en la base de datos Redis dedicada de pruebas (DB 1) y comprueba que la clave ajena en DB 0 permanece intacta', async () => {
    // 0. Confirmar que la clave previa en DB 0 se creó correctamente con NX
    expect(claveCreadaPorEstaEjecucion).toBe(true);

    // 1. Comprobar que redisApp está efectivamente operando en DB 1
    // ioredis almacena el número de base en options.db
    expect(redisApp.options.db).toBe(1);

    // 2. Ejecutar operaciones reales de la aplicación sobre Redis DB 1:
    // A. Lista de revocación de sesiones
    const testSessionId = `test-sess-${Date.now()}`;
    await revocationList.revokeSession(testSessionId, 300);
    const estaRevocada = await revocationList.isSessionRevoked(testSessionId);
    expect(estaRevocada).toBe(true);

    // B. Candados distribuidos
    const lockKey = `lock:appointment:doctor:doc-test:slot:${Date.now()}`;
    const acquired = await redisApp.set(lockKey, 'token-123', 'PX', 5000, 'NX');
    expect(acquired).toBe('OK');

    // C. Cache de disponibilidad
    const cacheKey = `cache:availability:doc-test:${Date.now()}`;
    await redisApp.set(cacheKey, JSON.stringify({ slots: [] }), 'EX', 60);

    // 3. Demostración de Aislamiento:
    // Las claves de DB 1 NO deben existir en DB 0
    const existeRevocacionEnDev = await redisDev.exists(`hhrh:revoked:session:${testSessionId}`);
    expect(existeRevocacionEnDev).toBe(0);

    const existeLockEnDev = await redisDev.exists(lockKey);
    expect(existeLockEnDev).toBe(0);

    const existeCacheEnDev = await redisDev.exists(cacheKey);
    expect(existeCacheEnDev).toBe(0);

    // 4. Comprobar que la clave ajena en DB 0 permanece intacta y con su valor íntegro
    const valorDevActual = await redisDev.get(claveDevExterna);
    expect(valorDevActual).toBe(valorDevExterno);

    // 5. Limpieza puntual de las claves creadas en DB 1
    await redisApp.del(`hhrh:revoked:session:${testSessionId}`);
    await redisApp.del(lockKey);
    await redisApp.del(cacheKey);
  });
});
