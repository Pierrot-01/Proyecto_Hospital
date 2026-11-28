import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../application/ports/auditoria.service.port';
import type { PasswordHasher } from '../../application/ports/password-hasher.port';
import type { Reloj } from '../../application/ports/reloj.port';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import {
  AUDITORIA_SERVICE,
  PASSWORD_HASHER,
  RELOJ,
  SESION_REPOSITORY,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import { PoliticaPassword } from '../../domain/value-objects/politica-password';

export interface CambiarPasswordInput {
  usuarioId: string;
  sessionId: string;
  roles: readonly string[];
  currentPassword: string;
  newPassword: string;
  ip: string;
  userAgent: string | null;
}

@Injectable()
export class CambiarPasswordUseCase {
  private readonly politica = new PoliticaPassword();

  constructor(
    @Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
  ) {}

  async execute(input: CambiarPasswordInput): Promise<void> {
    const ahora = this.reloj.ahora();
    const usuario = await this.usuarios.findById(input.usuarioId);
    if (!usuario) {
      throw new AppException(
        ERRORES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        'Sesión inválida o expirada.',
      );
    }

    const actualValida = await this.hasher.verify(usuario.passwordHash, input.currentPassword);
    if (!actualValida) {
      throw new AppException(
        ERRORES.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
        'La contraseña actual no es correcta.',
      );
    }

    const resultado = this.politica.validar(input.newPassword);
    if (!resultado.valida) {
      throw new AppException(
        ERRORES.PASSWORD_POLICY,
        HttpStatus.UNPROCESSABLE_ENTITY,
        'La contraseña no cumple la política de seguridad.',
        resultado.motivos.map((motivo) => ({ field: 'newPassword', message: motivo })),
      );
    }

    const hash = await this.hasher.hash(input.newPassword);
    await this.usuarios.updatePasswordHash(usuario.id, hash, ahora);
    await this.sesiones.revokeAllByUserExcept(
      usuario.id,
      input.sessionId,
      ahora,
      'PASSWORD_CHANGED',
    );

    await this.auditoria.append({
      tipoEvento: 'PASSWORD_CHANGED',
      actorUsuarioId: usuario.id,
      actorRoles: input.roles,
      accion: 'PASSWORD_CHANGE',
      recursoTipo: 'USER',
      recursoId: usuario.id,
      resultado: 'SUCCESS',
      ipOrigen: input.ip,
      userAgent: input.userAgent,
      metadata: {},
    });
  }
}
