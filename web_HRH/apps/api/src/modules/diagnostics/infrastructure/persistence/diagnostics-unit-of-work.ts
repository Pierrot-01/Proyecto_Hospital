import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type {
  DiagnosticsTransaction,
  DiagnosticsUnitOfWork,
} from '../../application/ports/diagnostics-unit-of-work.port';
import { DiagnosticsDrizzleRepository } from './diagnostics.drizzle-repository';
import { StorageCleanupDrizzleRepository } from './storage-cleanup.drizzle-repository';
import { AuditoriaDrizzleRepository } from '../../../identity/infrastructure/persistence/auditoria.drizzle-repository';
import { AuditService } from '../../../identity/infrastructure/audit/audit.service';

@Injectable()
export class DiagnosticsDrizzleUnitOfWork implements DiagnosticsUnitOfWork {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  execute<T>(resultId: string, operation: (tx: DiagnosticsTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      // Serializa operaciones concurrentes sobre el mismo informe diagnóstico.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${resultId}, 0))`);
      // Serializa la cadena hash de audit_events para evitar colisiones de secuencia/prev_hash.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(748292)`);

      return operation({
        diagnostics: new DiagnosticsDrizzleRepository(tx),
        storageCleanup: new StorageCleanupDrizzleRepository(tx),
        outbox: {
          async enqueue(eventType, payload) {
            await tx.execute(sql`INSERT INTO outbox (event_type, payload)
              VALUES (${eventType}, ${JSON.stringify(payload)}::jsonb)`);
          },
        },
        auditoria: new AuditService(new AuditoriaDrizzleRepository(tx), {
          ahora: () => new Date(),
        }),
      });
    });
  }
}
