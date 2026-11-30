import type { AuditoriaServicePort } from './auditoria.service.port';
import type { PasswordResetRepository } from './password-reset.repository';
import type { RegistroRepository } from './registro.repository';
import type { RepresentacionRepository } from './representacion.repository';
import type { RolRepository } from './rol.repository';
import type { SesionRepository } from './sesion.repository';
import type { UsuarioRepository } from './usuario.repository';
import type { Representacion } from '../../domain/entities/representacion';
import type { Usuario } from '../../domain/entities/usuario';

export interface TransactionalUsuarioRepository extends UsuarioRepository {
  findByIdForUpdate(id: string): Promise<Usuario | null>;
}

export interface TransactionalRepresentacionRepository extends RepresentacionRepository {
  findByIdForUpdate(id: string): Promise<Representacion | null>;
}

export interface IdentityOutboxPort {
  enqueue(eventType: string, payload: Record<string, unknown>): Promise<void>;
}

export interface IdentityTransaction {
  /**
   * Serializa mutaciones sobre administradores y bloquea con SELECT ... FOR UPDATE
   * las filas de cuentas ADMINISTRADOR activas, devolviendo sus IDs actuales.
   */
  lockActiveAdmins(ahora: Date): Promise<string[]>;
  usuarios: TransactionalUsuarioRepository;
  roles: RolRepository;
  sesiones: SesionRepository;
  tokensReset: PasswordResetRepository;
  representaciones: TransactionalRepresentacionRepository;
  /** Spec 008: registro de pacientes, niveles de acceso y verificación de identidad. */
  registro: RegistroRepository;
  outbox: IdentityOutboxPort;
  auditoria: AuditoriaServicePort;
}

export interface IdentityUnitOfWork {
  execute<T>(operation: (tx: IdentityTransaction) => Promise<T>): Promise<T>;
}
