import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { EventoAuditoria, type TipoRecursoAuditoria } from '../../domain/entities/evento-auditoria';
import type {
  AuditoriaRepository,
  FiltroAuditoria,
} from '../../application/ports/auditoria.repository';
import { auditEvents, auditorScopes } from './schema';

type FilaAuditoria = typeof auditEvents.$inferSelect;

export class ConflictoCadenaAuditoria extends Error {
  constructor() {
    super('La cadena de auditoría cambió durante la transacción.');
  }
}

function mapear(fila: FilaAuditoria): EventoAuditoria {
  return new EventoAuditoria({
    id: fila.id,
    secuencia: fila.sequence,
    tipoEvento: fila.eventType,
    actorUsuarioId: fila.actorUserId,
    actorRoles: fila.actorRoles,
    accion: fila.action,
    recursoTipo: fila.resourceType as TipoRecursoAuditoria,
    recursoId: fila.resourceId,
    resultado: fila.result,
    ipOrigen: fila.ipOrigin,
    userAgent: fila.userAgent,
    ocurridoEn: fila.occurredAt,
    metadata: fila.metadata,
    prevHash: fila.prevHash,
    hash: fila.hash,
  });
}

@Injectable()
export class AuditoriaDrizzleRepository implements AuditoriaRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async append(evento: EventoAuditoria): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(748292)`);
      const [ultimo] = await tx
        .select({ hash: auditEvents.hash })
        .from(auditEvents)
        .orderBy(desc(auditEvents.sequence))
        .limit(1);
      const ultimoHash = ultimo?.hash ?? null;
      if (evento.prevHash !== ultimoHash) {
        throw new ConflictoCadenaAuditoria();
      }

      await tx.insert(auditEvents).values({
        id: evento.id,
        eventType: evento.tipoEvento,
        actorUserId: evento.actorUsuarioId,
        actorRoles: evento.actorRoles,
        action: evento.accion,
        resourceType: evento.recursoTipo,
        resourceId: evento.recursoId,
        result: evento.resultado,
        ipOrigin: evento.ipOrigen,
        userAgent: evento.userAgent,
        occurredAt: evento.ocurridoEn,
        metadata: evento.metadata,
        prevHash: evento.prevHash,
        hash: evento.hash,
      });
    });
  }

  async lastHash(): Promise<string | null> {
    const [ultimo] = await this.db
      .select({ hash: auditEvents.hash })
      .from(auditEvents)
      .orderBy(desc(auditEvents.sequence))
      .limit(1);
    return ultimo?.hash ?? null;
  }

  async findVisible(
    filtro: FiltroAuditoria,
  ): Promise<{ items: EventoAuditoria[]; total: number }> {
    const visibilidad = sql`EXISTS (
      SELECT 1 FROM ${auditorScopes} AS s
      WHERE s.auditor_user_id = ${filtro.auditorUsuarioId}
        AND s.revoked_at IS NULL
        AND (
          (s.scope_type = 'MODULE' AND ${auditEvents.resourceType} = s.scope_ref)
          OR (s.scope_type = 'PATIENT' AND ${auditEvents.metadata}->>'patient_id' = s.scope_ref)
        )
    )`;

    const condiciones = [visibilidad];
    if (filtro.desde) condiciones.push(gte(auditEvents.occurredAt, filtro.desde));
    if (filtro.hasta) condiciones.push(lte(auditEvents.occurredAt, filtro.hasta));
    if (filtro.actorUsuarioId) {
      condiciones.push(eq(auditEvents.actorUserId, filtro.actorUsuarioId));
    }
    if (filtro.tipoEvento) condiciones.push(eq(auditEvents.eventType, filtro.tipoEvento));
    if (filtro.recursoTipo) condiciones.push(eq(auditEvents.resourceType, filtro.recursoTipo));
    if (filtro.recursoId) condiciones.push(eq(auditEvents.resourceId, filtro.recursoId));
    if (filtro.resultado) {
      condiciones.push(
        eq(auditEvents.result, filtro.resultado as 'SUCCESS' | 'DENIED' | 'ERROR'),
      );
    }

    const where = and(...condiciones);
    const [conteo] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditEvents)
      .where(where);
    const filas = await this.db
      .select()
      .from(auditEvents)
      .where(where)
      .orderBy(desc(auditEvents.sequence))
      .limit(filtro.pageSize)
      .offset((filtro.page - 1) * filtro.pageSize);

    return { items: filas.map(mapear), total: conteo?.total ?? 0 };
  }

  async findVisibleById(auditorUsuarioId: string, eventoId: string): Promise<EventoAuditoria | null> {
    const visibilidad = sql`EXISTS (
      SELECT 1 FROM ${auditorScopes} AS s
      WHERE s.auditor_user_id = ${auditorUsuarioId}
        AND s.revoked_at IS NULL
        AND (
          (s.scope_type = 'MODULE' AND ${auditEvents.resourceType} = s.scope_ref)
          OR (s.scope_type = 'PATIENT' AND ${auditEvents.metadata}->>'patient_id' = s.scope_ref)
        )
    )`;
    const [fila] = await this.db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.id, eventoId), visibilidad))
      .limit(1);
    return fila ? mapear(fila) : null;
  }

  async listAll(): Promise<EventoAuditoria[]> {
    const filas = await this.db.select().from(auditEvents).orderBy(asc(auditEvents.sequence));
    return filas.map(mapear);
  }
}
