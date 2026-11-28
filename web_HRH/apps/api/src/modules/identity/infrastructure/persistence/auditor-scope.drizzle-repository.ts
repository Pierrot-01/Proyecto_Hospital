import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import {
  AlcanceAuditoria,
  type TipoAlcanceAuditoria,
} from '../../domain/entities/alcance-auditoria';
import type { AuditorScopeRepository } from '../../application/ports/auditor-scope.repository';
import { auditorScopes } from './schema';

@Injectable()
export class AuditorScopeDrizzleRepository implements AuditorScopeRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async listActive(auditorUsuarioId: string): Promise<AlcanceAuditoria[]> {
    const filas = await this.db
      .select()
      .from(auditorScopes)
      .where(
        and(eq(auditorScopes.auditorUserId, auditorUsuarioId), isNull(auditorScopes.revokedAt)),
      );
    return filas.map((fila) => this.mapear(fila));
  }

  async create(input: {
    id: string;
    auditorUsuarioId: string;
    tipoAlcance: TipoAlcanceAuditoria;
    referencia: string;
    otorgadoPor: string | null;
    ahora: Date;
  }): Promise<AlcanceAuditoria> {
    const [fila] = await this.db
      .insert(auditorScopes)
      .values({
        id: input.id,
        auditorUserId: input.auditorUsuarioId,
        scopeType: input.tipoAlcance,
        scopeRef: input.referencia,
        grantedBy: input.otorgadoPor,
        grantedAt: input.ahora,
      })
      .returning();
    if (!fila) throw new Error('No se pudo crear el alcance de auditoría.');
    return this.mapear(fila);
  }

  async revoke(id: string, ahora: Date): Promise<void> {
    await this.db
      .update(auditorScopes)
      .set({ revokedAt: ahora })
      .where(and(eq(auditorScopes.id, id), isNull(auditorScopes.revokedAt)));
  }

  private mapear(fila: typeof auditorScopes.$inferSelect): AlcanceAuditoria {
    return new AlcanceAuditoria({
      id: fila.id,
      auditorUsuarioId: fila.auditorUserId,
      tipoAlcance: fila.scopeType,
      referencia: fila.scopeRef,
      otorgadoPor: fila.grantedBy,
      otorgadoEn: fila.grantedAt,
      revocadoEn: fila.revokedAt,
    });
  }
}
