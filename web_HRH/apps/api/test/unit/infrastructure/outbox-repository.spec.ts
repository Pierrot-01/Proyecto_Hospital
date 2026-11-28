import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { OutboxDrizzleRepository } from '../../../src/modules/identity/infrastructure/messaging/outbox.repository';

describe('OutboxDrizzleRepository (Persistencia, Reintentos y Backoff)', () => {
  let mockPool: { query: unknown };
  let repository: OutboxDrizzleRepository;
  let executedQueries: { sql: string; params: unknown[] | undefined }[] = [];

  beforeEach(() => {
    executedQueries = [];
    mockPool = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        executedQueries.push({ sql, params });
        if (sql.includes('RETURNING id, event_type, payload, attempts')) {
          return {
            rows: [
              {
                id: 'outbox-uuid-1',
                event_type: 'APPOINTMENT_CANCELLED_BY_HOSPITAL',
                payload: { citaId: 'c-1' },
                attempts: 1,
              },
            ],
            rowCount: 1,
          } as never;
        }
        return { rows: [], rowCount: 1 } as never;
      }),
    };
    repository = new OutboxDrizzleRepository(mockPool as unknown as Pool);
  });

  it('encola un evento en la tabla outbox serializado como JSONB', async () => {
    await repository.enqueue('TEST_EVENT', { clave: 'valor123' });

    expect(executedQueries.length).toBe(1);
    expect(executedQueries[0]?.sql).toContain('INSERT INTO outbox (event_type, payload)');
    expect(executedQueries[0]?.params).toEqual(['TEST_EVENT', JSON.stringify({ clave: 'valor123' })]);
  });

  it('reclama lote de mensajes pendientes usando FOR UPDATE SKIP LOCKED', async () => {
    const lote = await repository.claimBatch(5);

    expect(lote.length).toBe(1);
    expect(lote[0]?.id).toBe('outbox-uuid-1');
    expect(lote[0]?.eventType).toBe('APPOINTMENT_CANCELLED_BY_HOSPITAL');
    expect(executedQueries[0]?.sql).toContain("payload - 'token'");
    expect(executedQueries[1]?.sql).toContain('FOR UPDATE SKIP LOCKED');
    expect(executedQueries[1]?.params).toEqual([5]);
  });

  it('marca un mensaje como SENT limpiando errores previos', async () => {
    await repository.markSent('outbox-uuid-1');

    expect(executedQueries[0]?.sql).toContain("status = 'SENT'");
    expect(executedQueries[0]?.params).toEqual(['outbox-uuid-1']);
  });

  it('reintenta con status PENDING y calcula el intervalo de backoff para intentos < 5', async () => {
    // Intento 1 -> backoff de 60s
    await repository.markFailed('outbox-uuid-1', 'Timeout SMTP', 1);
    expect(executedQueries[0]?.sql).toContain("status = 'PENDING'");
    expect(executedQueries[0]?.params).toEqual(['outbox-uuid-1', 'Timeout SMTP', 60]);

    // Intento 2 -> backoff de 300s (5 min)
    await repository.markFailed('outbox-uuid-1', 'Timeout SMTP', 2);
    expect(executedQueries[1]?.params).toEqual(['outbox-uuid-1', 'Timeout SMTP', 300]);

    // Intento 3 -> backoff de 900s (15 min)
    await repository.markFailed('outbox-uuid-1', 'Timeout SMTP', 3);
    expect(executedQueries[2]?.params).toEqual(['outbox-uuid-1', 'Timeout SMTP', 900]);
  });

  it('pasa a status FAILED de forma definitiva cuando se alcanzan o superan los 5 intentos', async () => {
    await repository.markFailed('outbox-uuid-1', 'Fallo irrecuperable de red', 5);

    expect(executedQueries[0]?.sql).toContain("status = 'FAILED'");
    expect(executedQueries[0]?.params).toEqual(['outbox-uuid-1', 'Fallo irrecuperable de red']);
  });
});
