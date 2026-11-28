import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type { AgendaTransaction, AgendaUnitOfWork } from '../../application/ports/agenda-unit-of-work.port';
import { HorarioDrizzleRepository } from './horario.drizzle-repository';
import { CitaDrizzleRepository } from './cita.drizzle-repository';
import { AuditoriaDrizzleRepository } from '../../../identity/infrastructure/persistence/auditoria.drizzle-repository';
import { AuditService } from '../../../identity/infrastructure/audit/audit.service';

@Injectable()
export class AgendaDrizzleUnitOfWork implements AgendaUnitOfWork {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  execute<T>(doctorId: string, operation: (tx: AgendaTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      // Serializa bloqueos del mismo profesional dentro de PostgreSQL.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${doctorId}, 0))`);
      // El mismo candado que usa la cadena, antes de leer su último hash.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(748292)`);
      return operation({
        disponibilidad: new HorarioDrizzleRepository(tx),
        citas: new CitaDrizzleRepository(tx),
        outbox: {
          async enqueue(eventType, payload) {
            await tx.execute(sql`INSERT INTO outbox (event_type, payload)
              VALUES (${eventType}, ${JSON.stringify(payload)}::jsonb)`);
          },
        },
        auditoria: new AuditService(new AuditoriaDrizzleRepository(tx), { ahora: () => new Date() }),
      });
    });
  }
}
