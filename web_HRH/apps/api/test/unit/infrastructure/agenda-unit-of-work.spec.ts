import { describe, expect, it, vi } from 'vitest';
import { AgendaDrizzleUnitOfWork } from '../../../src/modules/appointments/infrastructure/persistence/agenda-unit-of-work';
import type { Database } from '../../../src/shared/database/database.module';

describe('AgendaDrizzleUnitOfWork (Transaccionalidad ACID y Candados de Agenda)', () => {
  it('adquiere candado consultivo de médico y de cadena de auditoría dentro de la misma transacción', async () => {
    const executedSqls: string[] = [];
    const mockTx = {
      execute: vi.fn(async (query: { queryChunks?: unknown[] }) => {
        executedSqls.push(JSON.stringify(query));
        return { rows: [] };
      }),
      select: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };

    const mockDb = {
      transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
        return callback(mockTx);
      }),
    };

    const uow = new AgendaDrizzleUnitOfWork(mockDb as unknown as Database);
    const doctorId = 'doctor-uuid-456';

    const resultado = await uow.execute(doctorId, async (tx) => {
      expect(tx.disponibilidad).toBeDefined();
      expect(tx.citas).toBeDefined();
      expect(tx.outbox).toBeDefined();
      expect(tx.auditoria).toBeDefined();
      return 'OPERACION_COMPLETADA';
    });

    expect(resultado).toBe('OPERACION_COMPLETADA');
    expect(mockDb.transaction).toHaveBeenCalledTimes(1);

    // Verificar que se ejecutaron los dos pg_advisory_xact_lock
    const sqlsJoined = executedSqls.join(' ');
    expect(sqlsJoined).toContain('pg_advisory_xact_lock');
    expect(sqlsJoined).toContain('748292'); // Candado global de auditoría
  });

  it('revierte la transacción completa y propaga el error ante cualquier fallo en la operación', async () => {
    const mockTx = {
      execute: vi.fn().mockResolvedValue({ rows: [] }),
    };

    const mockDb = {
      transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
        // En Drizzle/Postgres, si la callback lanza una excepción, la transacción se aborta/revierte
        return callback(mockTx);
      }),
    };

    const uow = new AgendaDrizzleUnitOfWork(mockDb as unknown as Database);

    await expect(
      uow.execute('doctor-uuid-789', async (tx) => {
        await tx.outbox.enqueue('TEST_EVENT', { id: 1 });
        throw new Error('Fallo simulado en la operación de agenda');
      }),
    ).rejects.toThrow('Fallo simulado en la operación de agenda');
  });
});
