import { randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../application/ports/auditoria.service.port';
import type { Reloj } from '../../application/ports/reloj.port';
import type { RevocationList } from '../../application/ports/revocation-list.port';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import type { TokenService } from '../../application/ports/token-service.port';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import {
  AUDITORIA_SERVICE,
  RELOJ,
  REVOCATION_LIST,
  SESION_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import type { RolCode } from '../../domain/entities/rol';
import type { Usuario } from '../../domain/entities/usuario';
import { PoliticaSesion } from '../../domain/value-objects/politica-sesion';

export interface RenovarSesionInput {
  refreshToken: string;
  ip: string;
  userAgent: string | null;
}

export interface ResultadoRenovacion {
  usuario: Usuario;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiraEn: Date;
  roles: RolCode[];
}

@Injectable()
export class RenovarSesionUseCase {
  constructor(
    @Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository,
    @Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(REVOCATION_LIST) private readonly revocaciones: RevocationList,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(input: RenovarSesionInput): Promise<ResultadoRenovacion> {
    const ahora = this.reloj.ahora();
    const sessionId = input.refreshToken.split('.')[0];
    if (!sessionId) this.rechazar();
    const sesion = await this.sesiones.findById(sessionId);
    if (!sesion) this.rechazar();

    const hashRecibido = this.tokens.hashRefresh(input.refreshToken);
    if (sesion.refreshTokenHash !== hashRecibido) {
      await this.sesiones.revokeAllByUser(sesion.usuarioId, ahora, 'REUSE_DETECTADO');
      await this.revocaciones.revokeSession(
        sesion.id,
        this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true }),
      );
      await this.auditoria.append({
        tipoEvento: 'SESSION_REUSE_DETECTED',
        actorUsuarioId: sesion.usuarioId,
        actorRoles: await this.usuarios.findRoles(sesion.usuarioId),
        accion: 'REFRESH',
        recursoTipo: 'SESSION',
        recursoId: sesion.id,
        resultado: 'DENIED',
        ipOrigen: input.ip,
        userAgent: input.userAgent,
        metadata: {},
      });
      this.rechazar();
    }

    if (!sesion.estaActiva()) this.rechazar();

    const politica = new PoliticaSesion(
      this.config.get('SESSION_IDLE_TTL_SECONDS', { infer: true }) * 1000,
      this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true }) * 1000,
    );
    if (politica.estaExpirada(sesion.creadaEn, sesion.ultimoUsoEn, ahora)) {
      await this.sesiones.markStatus(sesion.id, 'EXPIRADA', ahora, 'EXPIRACION');
      await this.auditoria.append({
        tipoEvento: 'SESSION_EXPIRED',
        actorUsuarioId: sesion.usuarioId,
        actorRoles: await this.usuarios.findRoles(sesion.usuarioId),
        accion: 'REFRESH',
        recursoTipo: 'SESSION',
        recursoId: sesion.id,
        resultado: 'DENIED',
        ipOrigen: input.ip,
        userAgent: input.userAgent,
        metadata: {},
      });
      this.rechazar();
    }

    const usuario = await this.usuarios.findById(sesion.usuarioId);
    if (!usuario || !usuario.puedeAutenticarse(ahora)) this.rechazar();

    const roles = await this.usuarios.findRoles(usuario.id);
    const nuevoRefresh = this.tokens.generateRefreshToken(sesion.id);
    const nuevoCsrf = this.tokens.generateCsrfToken();
    await this.sesiones.rotate(sesion.id, nuevoRefresh.hash, nuevoCsrf.hash, ahora);

    const accessToken = await this.tokens.signAccess(
      {
        sub: usuario.id,
        sessionId: sesion.id,
        roles,
        jti: randomUUID(),
      },
      this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
    );

    return {
      usuario,
      accessToken,
      refreshToken: nuevoRefresh.token,
      sessionId: sesion.id,
      expiraEn: sesion.expiraAbsolutaEn,
      roles,
    };
  }

  private rechazar(): never {
    throw new AppException(
      ERRORES.UNAUTHENTICATED,
      HttpStatus.UNAUTHORIZED,
      'Sesión inválida o expirada.',
    );
  }
}
