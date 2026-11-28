import type { EstadoSesion, Sesion } from '../../domain/entities/sesion';

export interface SesionRepository {
  create(sesion: Sesion): Promise<void>;
  findById(id: string): Promise<Sesion | null>;
  findActiveById(id: string): Promise<Sesion | null>;
  findByRefreshHash(refreshTokenHash: string): Promise<Sesion | null>;
  rotate(id: string, refreshTokenHash: string, csrfSecretHash: string, ahora: Date): Promise<void>;
  touch(id: string, ahora: Date): Promise<void>;
  markStatus(id: string, estado: EstadoSesion, ahora: Date, motivo: string): Promise<void>;
  listActiveByUser(usuarioId: string): Promise<Sesion[]>;
  revokeAllByUser(usuarioId: string, ahora: Date, motivo: string): Promise<void>;
  revokeAllByUserExcept(
    usuarioId: string,
    exceptSessionId: string,
    ahora: Date,
    motivo: string,
  ): Promise<void>;
}
