import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { RolCode } from '../../domain/entities/rol';
import { tienePermiso } from '../../domain/services/matriz-permisos';
import { PERMISSION_KEY } from '../decorators/require-permission.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { RequestConUsuario } from '../types/authenticated-user';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permisoRequerido = this.reflector.getAllAndOverride<string | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const rolesRequeridos = this.reflector.getAllAndOverride<RolCode[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!permisoRequerido && (!rolesRequeridos || rolesRequeridos.length === 0)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<FastifyRequest & RequestConUsuario>();
    const usuario = request.user;
    if (!usuario) {
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    if (rolesRequeridos && rolesRequeridos.length > 0) {
      const tieneRolValido = rolesRequeridos.some((rol) => usuario.roles.includes(rol));
      if (!tieneRolValido) {
        this.logger.warn(
          `Acceso denegado por rol: usuario=${usuario.id} rolesUsuario=[${usuario.roles.join(
            ', ',
          )}] rolesRequeridos=[${rolesRequeridos.join(', ')}] ruta=${request.url}`,
        );
        throw new AppException(
          ERRORES.FORBIDDEN_SCOPE,
          403,
          'No tiene el rol requerido para realizar esta operación.',
        );
      }
    }

    if (permisoRequerido) {
      const cuentaConPermiso =
        usuario.permissions?.includes(permisoRequerido) ||
        tienePermiso(usuario.roles, permisoRequerido);

      if (!cuentaConPermiso) {
        this.logger.warn(
          `Acceso denegado por permiso: usuario=${usuario.id} permiso=${permisoRequerido} ruta=${request.url}`,
        );
        throw new AppException(
          ERRORES.FORBIDDEN_SCOPE,
          403,
          'No tiene permisos para realizar esta operación.',
        );
      }
    }

    return true;
  }
}
