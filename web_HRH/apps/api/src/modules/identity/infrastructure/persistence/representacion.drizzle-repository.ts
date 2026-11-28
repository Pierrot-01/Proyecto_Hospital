import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import {
  Representacion,
  type AlcanceRepresentacion,
} from '../../domain/entities/representacion';
import type {
  FiltroRepresentacion,
  RepresentacionRepository,
} from '../../application/ports/representacion.repository';
import {
  representationEvidence,
  representationScopes,
  representations,
} from './schema';

type FilaRepresentacion = typeof representations.$inferSelect;

@Injectable()
export class RepresentacionDrizzleRepository implements RepresentacionRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async create(representacion: Representacion): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(representations).values({
        id: representacion.id,
        patientId: representacion.pacienteId,
        representativeUserId: representacion.representanteUsuarioId,
        status: representacion.estado,
        startsAt: representacion.iniciaEn,
        endsAt: representacion.finalizaEn,
        requestedBy: representacion.solicitadoPor,
        verificationReference: representacion.referenciaVerificacion,
        verificationSource: representacion.origenVerificacion,
        grantedBy: representacion.otorgadoPor,
        rejectedBy: representacion.rechazadoPor,
        rejectedAt: representacion.rechazadaEn,
        revokedBy: representacion.revocadoPor,
        revokedAt: representacion.revocadaEn,
        rejectionReason: representacion.motivoRechazo,
        createdAt: representacion.creadaEn,
        updatedAt: representacion.actualizadaEn,
      });
      if (representacion.alcances.length > 0) {
        await tx.insert(representationScopes).values(
          representacion.alcances.map((alcance) => ({
            representationId: representacion.id,
            scopeCode: alcance,
          })),
        );
      }
    });
  }

  async findById(id: string): Promise<Representacion | null> {
    const [fila] = await this.db
      .select()
      .from(representations)
      .where(eq(representations.id, id))
      .limit(1);
    return fila ? this.mapear(fila) : null;
  }

  async findByIdForUpdate(id: string): Promise<Representacion | null> {
    const [fila] = await this.db
      .select()
      .from(representations)
      .where(eq(representations.id, id))
      .for('update')
      .limit(1);
    return fila ? this.mapear(fila) : null;
  }

  async findActive(
    pacienteId: string,
    representanteUsuarioId: string,
  ): Promise<Representacion | null> {
    const [fila] = await this.db
      .select()
      .from(representations)
      .where(
        and(
          eq(representations.patientId, pacienteId),
          eq(representations.representativeUserId, representanteUsuarioId),
          eq(representations.status, 'ACTIVA'),
        ),
      )
      .limit(1);
    return fila ? this.mapear(fila) : null;
  }

  async update(representacion: Representacion): Promise<void> {
    await this.db
      .update(representations)
      .set({
        status: representacion.estado,
        startsAt: representacion.iniciaEn,
        endsAt: representacion.finalizaEn,
        verificationReference: representacion.referenciaVerificacion,
        verificationSource: representacion.origenVerificacion,
        grantedBy: representacion.otorgadoPor,
        rejectedBy: representacion.rechazadoPor,
        rejectedAt: representacion.rechazadaEn,
        revokedBy: representacion.revocadoPor,
        revokedAt: representacion.revocadaEn,
        rejectionReason: representacion.motivoRechazo,
        updatedAt: representacion.actualizadaEn,
      })
      .where(eq(representations.id, representacion.id));
  }

  async list(
    filtro: FiltroRepresentacion,
  ): Promise<{ items: Representacion[]; total: number }> {
    const condiciones = [];
    if (filtro.estado) condiciones.push(eq(representations.status, filtro.estado));
    if (filtro.pacienteId) condiciones.push(eq(representations.patientId, filtro.pacienteId));

    const esGestor =
      filtro.roles.includes('ADMINISTRADOR') || filtro.roles.includes('AGENTE_ADMISION');
    if (!esGestor) {
      if (filtro.roles.includes('REPRESENTANTE') && !filtro.roles.includes('PACIENTE')) {
        condiciones.push(eq(representations.representativeUserId, filtro.usuarioId));
      } else if (filtro.roles.includes('PACIENTE') && !filtro.roles.includes('REPRESENTANTE')) {
        condiciones.push(
          sql`(${representations.representativeUserId} = ${filtro.usuarioId} OR ${representations.patientId} IN (SELECT id FROM patients WHERE user_id = ${filtro.usuarioId}))`,
        );
      } else {
        condiciones.push(
          sql`(${representations.representativeUserId} = ${filtro.usuarioId} OR ${representations.patientId} IN (SELECT id FROM patients WHERE user_id = ${filtro.usuarioId}))`,
        );
      }
    }

    const where = condiciones.length > 0 ? and(...condiciones) : undefined;
    const [conteo] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(representations)
      .where(where);
    const filas = await this.db
      .select()
      .from(representations)
      .where(where)
      .orderBy(sql`${representations.createdAt} desc`)
      .limit(filtro.pageSize)
      .offset((filtro.page - 1) * filtro.pageSize);

    const items = await Promise.all(filas.map((fila) => this.mapear(fila)));
    return { items, total: conteo?.total ?? 0 };
  }

  async expireDue(ahora: Date): Promise<Representacion[]> {
    const filas = await this.db
      .select()
      .from(representations)
      .where(and(eq(representations.status, 'ACTIVA'), lte(representations.endsAt, ahora)));
    if (filas.length === 0) return [];
    await this.db
      .update(representations)
      .set({ status: 'VENCIDA', updatedAt: ahora })
      .where(
        inArray(
          representations.id,
          filas.map((fila) => fila.id),
        ),
      );
    return filas.map(
      (fila) =>
        new Representacion({
          id: fila.id,
          pacienteId: fila.patientId,
          representanteUsuarioId: fila.representativeUserId,
          estado: 'VENCIDA',
          alcances: [],
          iniciaEn: fila.startsAt,
          finalizaEn: fila.endsAt,
          solicitadoPor: fila.requestedBy,
          referenciaVerificacion: fila.verificationReference,
          origenVerificacion: fila.verificationSource,
          otorgadoPor: fila.grantedBy,
          rechazadoPor: fila.rejectedBy,
          rechazadaEn: fila.rejectedAt,
          revocadoPor: fila.revokedBy,
          revocadaEn: fila.revokedAt,
          motivoRechazo: fila.rejectionReason,
          creadaEn: fila.createdAt,
          actualizadaEn: ahora,
        }),
    );
  }

  async addScopes(
    representacionId: string,
    alcances: readonly AlcanceRepresentacion[],
  ): Promise<void> {
    if (alcances.length === 0) return;
    await this.db
      .insert(representationScopes)
      .values(alcances.map((alcance) => ({ representationId: representacionId, scopeCode: alcance })))
      .onConflictDoNothing();
  }

  async listScopes(representacionId: string): Promise<AlcanceRepresentacion[]> {
    const filas = await this.db
      .select({ scopeCode: representationScopes.scopeCode })
      .from(representationScopes)
      .where(eq(representationScopes.representationId, representacionId));
    return filas.map((fila) => fila.scopeCode);
  }

  async hasEvidence(representacionId: string): Promise<boolean> {
    const [filaRep] = await this.db
      .select({ ref: representations.verificationReference })
      .from(representations)
      .where(eq(representations.id, representacionId))
      .limit(1);
    if (filaRep?.ref && filaRep.ref.trim().length > 0) {
      return true;
    }
    const [fila] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(representationEvidence)
      .where(eq(representationEvidence.representationId, representacionId));
    return (fila?.total ?? 0) > 0;
  }

  private async mapear(fila: FilaRepresentacion): Promise<Representacion> {
    const alcances = await this.listScopes(fila.id);
    return new Representacion({
      id: fila.id,
      pacienteId: fila.patientId,
      representanteUsuarioId: fila.representativeUserId,
      estado: fila.status,
      alcances,
      iniciaEn: fila.startsAt,
      finalizaEn: fila.endsAt,
      solicitadoPor: fila.requestedBy,
      referenciaVerificacion: fila.verificationReference,
      origenVerificacion: fila.verificationSource,
      otorgadoPor: fila.grantedBy,
      rechazadoPor: fila.rejectedBy,
      rechazadaEn: fila.rejectedAt,
      revocadoPor: fila.revokedBy,
      revocadaEn: fila.revokedAt,
      motivoRechazo: fila.rejectionReason,
      creadaEn: fila.createdAt,
      actualizadaEn: fila.updatedAt,
    });
  }
}
