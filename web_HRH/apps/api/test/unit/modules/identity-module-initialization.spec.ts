import { describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';

// Variables de entorno de prueba configuradas antes de cargar ConfigModule
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://test:test@localhost:5432/test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.MINIO_ENDPOINT = 'localhost';
process.env.MINIO_ACCESS_KEY = 'minioadmin';
process.env.MINIO_SECRET_KEY = 'minioadmin';
process.env.JWT_ISSUER = 'hhrh-test';
process.env.JWT_AUDIENCE = 'hhrh-test';
process.env.CSRF_SECRET = 'csrf-secret-with-at-least-32-characters';
process.env.SMTP_FROM = 'noreply@hhrh.gob.pe';
process.env.JWT_ACCESS_SECRET = 'jwt-access-secret-at-least-32-chars-long';

// La compilación de dist se garantiza de manera determinista y reproducible mediante el ciclo 'pretest' en package.json (pnpm build)
const apiRoot = resolve(__dirname, '../../..');
const distDir = resolve(apiRoot, 'dist');

// Carga CommonJS sincronizada mediante createRequire(__filename) para compartir el cache de módulos y preservar la identidad de Symbols
const nodeRequire = createRequire(__filename);
const { DRIZZLE, PG_POOL } = nodeRequire(resolve(distDir, 'shared/database/database.module'));
const { REDIS } = nodeRequire(resolve(distDir, 'shared/redis/redis.module'));
const { MINIO_CLIENT } = nodeRequire(resolve(distDir, 'shared/storage/minio.module'));
const { AUDITORIA_SERVICE } = nodeRequire(resolve(distDir, 'modules/identity/application/ports/tokens'));
const { AuditService } = nodeRequire(resolve(distDir, 'modules/identity/infrastructure/audit/audit.service'));
const { IdentityModule } = nodeRequire(resolve(distDir, 'modules/identity/identity.module'));
const { AppointmentsModule } = nodeRequire(resolve(distDir, 'modules/appointments/appointments.module'));
const { ReservarCitaUseCase } = nodeRequire(
  resolve(distDir, 'modules/appointments/application/use-cases/reservar-cita.usecase')
);
const { CancelarCitaUseCase } = nodeRequire(
  resolve(distDir, 'modules/appointments/application/use-cases/cancelar-cita.usecase')
);

describe('IdentityModule - Inicialización y Exportación de Auditoría (Hallazgo A03)', () => {
  const dummyPool = {
    end: vi.fn().mockResolvedValue(undefined),
  };

  const dummyDrizzle = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  };

  const dummyRedis = {
    quit: vi.fn().mockResolvedValue('OK'),
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
    eval: vi.fn().mockResolvedValue(1),
  };

  const dummyMinio = {
    presignedPutObject: vi.fn().mockResolvedValue('https://minio.local/put'),
    presignedGetObject: vi.fn().mockResolvedValue('https://minio.local/get'),
  };

  it('debe inicializar IdentityModule y exportar AUDITORIA_SERVICE y AuditService compartiendo la misma instancia (Hallazgo A03)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [IdentityModule],
    })
      .overrideProvider(PG_POOL)
      .useValue(dummyPool)
      .overrideProvider(DRIZZLE)
      .useValue(dummyDrizzle)
      .overrideProvider(REDIS)
      .useValue(dummyRedis)
      .overrideProvider(MINIO_CLIENT)
      .useValue(dummyMinio)
      .compile();

    expect(moduleRef).toBeDefined();

    // 1. Resolver mediante token Symbol(AUDITORIA_SERVICE)
    const auditByToken = moduleRef.get(AUDITORIA_SERVICE);
    expect(auditByToken).toBeDefined();
    expect(auditByToken).toBeInstanceOf(AuditService);

    // 2. Resolver mediante token de clase AuditService
    const auditByClass = moduleRef.get(AuditService);
    expect(auditByClass).toBeDefined();
    expect(auditByClass).toBeInstanceOf(AuditService);

    // 3. Verificar identidad de instancia única (Singleton / mismo objeto en memoria)
    expect(auditByToken).toBe(auditByClass);
  });

  it('debe permitir a AppointmentsModule resolver AuditoriaServicePort con la misma instancia exportada por IdentityModule', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [IdentityModule, AppointmentsModule],
    })
      .overrideProvider(PG_POOL)
      .useValue(dummyPool)
      .overrideProvider(DRIZZLE)
      .useValue(dummyDrizzle)
      .overrideProvider(REDIS)
      .useValue(dummyRedis)
      .overrideProvider(MINIO_CLIENT)
      .useValue(dummyMinio)
      .compile();

    expect(moduleRef).toBeDefined();

    // Resolver instancias desde el contexto del contenedor
    const auditFromIdentityToken = moduleRef.get(AUDITORIA_SERVICE);
    const auditFromIdentityClass = moduleRef.get(AuditService);
    const auditPortAppointments = moduleRef.get('AuditoriaServicePort');

    expect(auditFromIdentityToken).toBeDefined();
    expect(auditPortAppointments).toBeDefined();

    // Comprobar que el puerto en AppointmentsModule y los tokens en IdentityModule comparten la misma instancia
    expect(auditPortAppointments).toBe(auditFromIdentityToken);
    expect(auditPortAppointments).toBe(auditFromIdentityClass);

    // Verificar que los casos de uso consumidores de AppointmentsModule resuelven el servicio
    const reservarUseCase = moduleRef.get(ReservarCitaUseCase);
    const cancelarUseCase = moduleRef.get(CancelarCitaUseCase);
    expect(reservarUseCase).toBeDefined();
    expect(cancelarUseCase).toBeDefined();

    // Verificar que los casos de uso de AppointmentsModule resuelven obligatoriamente AgendaUnitOfWork (T046/T047)
    expect((reservarUseCase as unknown as { unitOfWork: unknown }).unitOfWork).toBeDefined();
    expect((cancelarUseCase as unknown as { unitOfWork: unknown }).unitOfWork).toBeDefined();
  });
});
