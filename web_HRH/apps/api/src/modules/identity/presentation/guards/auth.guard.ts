import type { RegistroRepository } from '../../application/ports/registro.repository';
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { Env } from '../../../../shared/config/env.schema';
import {
  REGISTRO_REPOSITORY,
  REVOCATION_LIST,
  SESION_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import type { RevocationList } from '../../application/ports/revocation-list.port';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import type { TokenService } from '../../application/ports/token-service.port';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import { permisosParaRoles } from '../../domain/services/matriz-permisos';
import { PoliticaSesion } from '../../domain/value-objects/politica-sesion';
import { PUBLIC_KEY } from '../decorators/public.decorator';
import { OPTIONAL_AUTH_KEY } from '../decorators/optional-auth.decorator';
import type { RequestConUsuario } from '../types/authenticated-user';

type RequestConCookies = FastifyRequest & RequestConUsuario;

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository,
    @Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository,
    @Inject(REVOCATION_LIST) private readonly revocaciones: RevocationList,
    @Inject(REGISTRO_REPOSITORY) private readonly registro: RegistroRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const esPublico = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (esPublico) return true;

    const esOpcional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<RequestConCookies>();
    const token = request.cookies?.['hr_session'];
    if (!token) {
      if (esOpcional) return true;
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    let payload;
    try {
      payload = await this.tokens.verifyAccess(token);
    } catch {
      if (esOpcional) return true;
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    if (await this.revocaciones.isSessionRevoked(payload.sessionId)) {
      if (esOpcional) return true;
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    const sesion = await this.sesiones.findActiveById(payload.sessionId);
    if (!sesion || sesion.usuarioId !== payload.sub) {
      if (esOpcional) return true;
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    const ahora = new Date();
    const politica = new PoliticaSesion(
      this.config.get('SESSION_IDLE_TTL_SECONDS', { infer: true }) * 1000,
      this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true }) * 1000,
    );
    if (politica.estaExpirada(sesion.creadaEn, sesion.ultimoUsoEn, ahora)) {
      await this.sesiones.markStatus(sesion.id, 'EXPIRADA', ahora, 'EXPIRACION');
      if (esOpcional) return true;
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    const usuario = await this.usuarios.findById(payload.sub);
    if (!usuario || !usuario.puedeAutenticarse(ahora)) {
      await this.sesiones.markStatus(sesion.id, 'REVOCADA', ahora, 'CUENTA_NO_HABILITADA');
      if (esOpcional) return true;
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    const roles = await this.usuarios.findRoles(usuario.id);
    request.user = {
      id: usuario.id,
      sessionId: sesion.id,
      roles,
      permissions: permisosParaRoles(roles),
    };

    if (ahora.getTime() - sesion.ultimoUsoEn.getTime() > 60_000) {
      await this.sesiones.touch(sesion.id, ahora);
    }

    await this.exigirCambioDeClaveTemporal(usuario.id, request.url, ahora);

    return true;
  }

  /**
   * Spec 008: una cuenta con clave temporal solo puede consultar su perfil, cerrar sesión y
   * cambiar la clave. Si la clave temporal venció, tampoco puede cambiarla: debe pedir otra.
   */
  private async exigirCambioDeClaveTemporal(userId: string, url: string, ahora: Date): Promise<void> {
    const datos = await this.registro.findRegistro(userId);
    if (!datos?.debeCambiarPassword) return;

    const ruta = url.split('?')[0] ?? '';
    const siempre = ['/auth/me', '/auth/csrf', '/auth/logout'].some((r) => ruta.endsWith(r));
    if (siempre) return;

    if (datos.claveTemporalVenceEn && datos.claveTemporalVenceEn.getTime() < ahora.getTime()) {
      throw new AppException(
        ERRORES.TEMP_PASSWORD_EXPIRED,
        403,
        'Su clave temporal venció. Solicite una nueva en ventanilla de Admisión.',
      );
    }
    if (ruta.endsWith('/auth/password/change')) return;

    throw new AppException(
      ERRORES.PASSWORD_CHANGE_REQUIRED,
      403,
      'Debe cambiar su clave temporal antes de continuar.',
    );
  }
}
