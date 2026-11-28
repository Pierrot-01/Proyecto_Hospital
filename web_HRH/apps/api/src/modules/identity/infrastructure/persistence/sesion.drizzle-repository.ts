import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ne, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { Sesion, type EstadoSesion } from '../../domain/entities/sesion';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import { sessions } from './schema';

type FilaSesion = typeof sessions.$inferSelect;

function mapear(fila: FilaSesion): Sesion {
  return new Sesion({
    id: fila.id,
    usuarioId: fila.userId,
    refreshTokenHash: fila.refreshTokenHash,
    csrfSecretHash: fila.csrfSecretHash,
    ipOrigen: fila.ipOrigin,
    userAgent: fila.userAgent,
    estado: fila.status,
    creadaEn: fila.createdAt,
    ultimoUsoEn: fila.lastSeenAt,
    expiraAbsolutaEn: fila.absoluteExpiresAt,
    revocadaEn: fila.revokedAt,
    motivoRevocacion: fila.revokedReason,
  });
}

@Injectable()
export class SesionDrizzleRepository implements SesionRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async create(sesion: Sesion): Promise<void> {
    await this.db.insert(sessions).values({
      id: sesion.id,
      userId: sesion.usuarioId,
      refreshTokenHash: sesion.refreshTokenHash,
      csrfSecretHash: sesion.csrfSecretHash,
      ipOrigin: sesion.ipOrigen,
      userAgent: sesion.userAgent,
      status: sesion.estado,
      createdAt: sesion.creadaEn,
      lastSeenAt: sesion.ultimoUsoEn,
      absoluteExpiresAt: sesion.expiraAbsolutaEn,
      revokedAt: sesion.revocadaEn,
      revokedReason: sesion.motivoRevocacion,
    });
  }

  async findById(id: string): Promise<Sesion | null> {
    const [fila] = await this.db.select().from(sessions).where(eq(sessions.id, id)).limit(1);
    return fila ? mapear(fila) : null;
  }

  async findActiveById(id: string): Promise<Sesion | null> {
    const [fila] = await this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.id, id), eq(sessions.status, 'ACTIVA')))
      .limit(1);
    return fila ? mapear(fila) : null;
  }

  async findByRefreshHash(refreshTokenHash: string): Promise<Sesion | null> {
    const [fila] = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.refreshTokenHash, refreshTokenHash))
      .limit(1);
    return fila ? mapear(fila) : null;
  }

  async rotate(
    id: string,
    refreshTokenHash: string,
    csrfSecretHash: string,
    ahora: Date,
  ): Promise<void> {
    await this.db
      .update(sessions)
      .set({
        refreshTokenHash,
        csrfSecretHash,
        lastSeenAt: ahora,
      })
      .where(and(eq(sessions.id, id), eq(sessions.status, 'ACTIVA')));
  }

  async touch(id: string, ahora: Date): Promise<void> {
    await this.db
      .update(sessions)
      .set({ lastSeenAt: ahora })
      .where(and(eq(sessions.id, id), eq(sessions.status, 'ACTIVA')));
  }

  async markStatus(id: string, estado: EstadoSesion, ahora: Date, motivo: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({
        status: estado,
        revokedAt: ahora,
        revokedReason: motivo,
      })
      .where(eq(sessions.id, id));
  }

  async listActiveByUser(usuarioId: string): Promise<Sesion[]> {
    const filas = await this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, usuarioId), eq(sessions.status, 'ACTIVA')))
      .orderBy(sql`${sessions.lastSeenAt} desc`);
    return filas.map(mapear);
  }

  async revokeAllByUser(usuarioId: string, ahora: Date, motivo: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ status: 'REVOCADA', revokedAt: ahora, revokedReason: motivo })
      .where(and(eq(sessions.userId, usuarioId), eq(sessions.status, 'ACTIVA')));
  }

  async revokeAllByUserExcept(
    usuarioId: string,
    exceptSessionId: string,
    ahora: Date,
    motivo: string,
  ): Promise<void> {
    await this.db
      .update(sessions)
      .set({ status: 'REVOCADA', revokedAt: ahora, revokedReason: motivo })
      .where(
        and(
          eq(sessions.userId, usuarioId),
          eq(sessions.status, 'ACTIVA'),
          ne(sessions.id, exceptSessionId),
        ),
      );
  }
}
