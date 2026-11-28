import { Inject, Injectable } from '@nestjs/common';
import { PG_POOL } from '../../../../shared/database/database.module';
import type { Pool } from 'pg';
import type { OutboxMessage, OutboxRepository } from '../../application/ports/outbox.repository';

const BACKOFF_SECONDS = [60, 300, 900, 3600, 21600] as const;

@Injectable()
export class OutboxDrizzleRepository implements OutboxRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async enqueue(eventType: string, payload: Record<string, unknown>): Promise<void> {
    await this.pool.query(
      `INSERT INTO outbox (event_type, payload) VALUES ($1, $2::jsonb)`,
      [eventType, JSON.stringify(payload)],
    );
  }

  async claimBatch(limit: number): Promise<OutboxMessage[]> {
    // Eliminar secretos terminales o fuera del TTL máximo, incluso de mensajes históricos.
    await this.pool.query(`UPDATE outbox
      SET payload = payload - 'token',
          status = CASE WHEN status IN ('PENDING', 'PROCESSING') THEN 'FAILED' ELSE status END,
          processed_at = COALESCE(processed_at, now())
      WHERE event_type = 'PASSWORD_RESET_REQUESTED' AND payload ? 'token'
        AND (status IN ('SENT', 'FAILED') OR created_at <= now() - interval '30 minutes')`);
    const resultado = await this.pool.query<{
      id: string;
      event_type: string;
      payload: Record<string, unknown>;
      attempts: number;
    }>(
      `UPDATE outbox
          SET status = 'PROCESSING', attempts = attempts + 1
        WHERE id IN (
          SELECT id
            FROM outbox
           WHERE status IN ('PENDING', 'PROCESSING')
             AND next_attempt_at <= now()
           ORDER BY next_attempt_at
           LIMIT $1
           FOR UPDATE SKIP LOCKED
        )
        RETURNING id, event_type, payload, attempts`,
      [limit],
    );
    return resultado.rows.map((fila) => ({
      id: fila.id,
      eventType: fila.event_type,
      payload: fila.payload,
      attempts: fila.attempts,
    }));
  }

  async markSent(id: string): Promise<void> {
    await this.pool.query(
      `UPDATE outbox SET status = 'SENT', processed_at = now(), last_error = NULL,
        payload = CASE WHEN event_type = 'PASSWORD_RESET_REQUESTED' THEN payload - 'token' ELSE payload END WHERE id = $1`,
      [id],
    );
  }

  async markFailed(id: string, error: string, attempts: number): Promise<void> {
    if (attempts >= BACKOFF_SECONDS.length) {
      await this.pool.query(
        `UPDATE outbox SET status = 'FAILED', last_error = $2, processed_at = now(),
          payload = CASE WHEN event_type = 'PASSWORD_RESET_REQUESTED' THEN payload - 'token' ELSE payload END WHERE id = $1`,
        [id, error.slice(0, 2000)],
      );
      return;
    }
    const espera = BACKOFF_SECONDS[Math.max(0, attempts - 1)] ?? 60;
    await this.pool.query(
      `UPDATE outbox
          SET status = 'PENDING',
              last_error = $2,
              next_attempt_at = now() + ($3::int * interval '1 second')
        WHERE id = $1`,
      [id, error.slice(0, 2000), espera],
    );
  }
}
