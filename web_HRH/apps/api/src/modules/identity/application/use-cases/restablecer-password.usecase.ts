import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../application/ports/auditoria.service.port';
import type { PasswordHasher } from '../../application/ports/password-hasher.port';
import type { PasswordResetRepository } from '../../application/ports/password-reset.repository';
import type { Reloj } from '../../application/ports/reloj.port';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import type { TokenService } from '../../application/ports/token-service.port';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import {
  AUDITORIA_SERVICE,
  PASSWORD_HASHER,
  PASSWORD_RESET_REPOSITORY,
  RELOJ,
  SESION_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import { PoliticaPassword } from '../../domain/value-objects/politica-password';

export interface RestablecerPasswordInput {
  token: string;
  newPassword: string;
  ip: string;
  userAgent: string | null;
}

@Injectable()
export class RestablecerPasswordUseCase {
  private readonly politica = new PoliticaPassword();

  constructor(
    @Inject(PASSWORD_RESET_REPOSITORY) private readonly tokensReset: PasswordResetRepository,
    @Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
  ) {}

  async execute(input: RestablecerPasswordInput): Promise<void> {
    const ahora = this.reloj.ahora();
    const registro = await this.tokensReset.findActiveByHash(this.tokens.hashRefresh(input.token));
    if (!registro) this.tokenInvalido();

    if (registro.expiresAt.getTime() <= ahora.getTime()) {
      await this.tokensReset.markUsed(registro.id, ahora);
      this.tokenInvalido();
    }

    const usuario = await this.usuarios.findById(registro.userId);
    if (!usuario) this.tokenInvalido();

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
    await this.tokensReset.markUsed(registro.id, ahora);
    await this.sesiones.revokeAllByUser(usuario.id, ahora, 'PASSWORD_RESET');

    await this.auditoria.append({
      tipoEvento: 'PASSWORD_RESET_COMPLETED',
      actorUsuarioId: usuario.id,
      actorRoles: await this.usuarios.findRoles(usuario.id),
      accion: 'PASSWORD_RESET',
      recursoTipo: 'USER',
      recursoId: usuario.id,
      resultado: 'SUCCESS',
      ipOrigen: input.ip,
      userAgent: input.userAgent,
      metadata: {},
    });
  }

  private tokenInvalido(): never {
    throw new AppException(
      ERRORES.RESET_TOKEN_INVALID,
      HttpStatus.GONE,
      'El enlace de recuperación no es válido o ya expiró.',
    );
  }
}
