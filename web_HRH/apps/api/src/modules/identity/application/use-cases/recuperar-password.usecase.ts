import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/config/env.schema';
import type { AuditoriaServicePort } from '../../application/ports/auditoria.service.port';
import type { Notificador } from '../../application/ports/notificador.port';
import type { PasswordResetRepository } from '../../application/ports/password-reset.repository';
import type { Reloj } from '../../application/ports/reloj.port';
import type { TokenService } from '../../application/ports/token-service.port';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import {
  AUDITORIA_SERVICE,
  NOTIFICADOR,
  PASSWORD_RESET_REPOSITORY,
  RELOJ,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import { DocumentoIdentidad } from '../../domain/value-objects/documento-identidad';

export interface RecuperarPasswordInput {
  tipoDocumento: 'DNI' | 'CE' | 'PASAPORTE';
  numeroDocumento: string;
  ip: string;
  userAgent: string | null;
}

@Injectable()
export class RecuperarPasswordUseCase {
  constructor(
    @Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository,
    @Inject(PASSWORD_RESET_REPOSITORY) private readonly tokensReset: PasswordResetRepository,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(NOTIFICADOR) private readonly notificador: Notificador,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(input: RecuperarPasswordInput): Promise<void> {
    const ahora = this.reloj.ahora();
    const documento = DocumentoIdentidad.crear(input.tipoDocumento, input.numeroDocumento);
    const usuario = await this.usuarios.findByDocument(
      documento.tipoDocumento,
      documento.numeroDocumento,
    );

    // Respuesta genérica: nunca revelar si la cuenta existe.
    if (!usuario || !usuario.estaActivo() || !usuario.email) return;

    const token = randomBytes(32).toString('base64url');
    const expiraEn = new Date(
      ahora.getTime() + this.config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true }) * 60_000,
    );

    await this.tokensReset.create({
      id: randomUUID(),
      userId: usuario.id,
      tokenHash: this.tokens.hashRefresh(token),
      requestedIp: input.ip,
      expiresAt: expiraEn,
      ahora,
    });

    await this.notificador.encolarRecuperacionPassword({
      usuarioId: usuario.id,
      email: usuario.email,
      token,
      expiraEn,
    });

    await this.auditoria.append({
      tipoEvento: 'PASSWORD_RESET_REQUESTED',
      actorUsuarioId: usuario.id,
      actorRoles: [],
      accion: 'PASSWORD_RESET_REQUEST',
      recursoTipo: 'USER',
      recursoId: usuario.id,
      resultado: 'SUCCESS',
      ipOrigen: input.ip,
      userAgent: input.userAgent,
      metadata: {},
    });
  }
}
