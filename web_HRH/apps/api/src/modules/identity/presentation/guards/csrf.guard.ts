import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CsrfService } from '../../../../shared/http/csrf.service';
import { PUBLIC_KEY } from '../decorators/public.decorator';
import type { RequestConUsuario } from '../types/authenticated-user';

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CsrfService) private readonly csrf: CsrfService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest & RequestConUsuario>();
    if (METODOS_SEGUROS.has(request.method.toUpperCase())) return true;

    const esPublico = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const encabezado = request.headers['x-csrf-token'];
    const token = typeof encabezado === 'string' ? encabezado : undefined;
    const sessionId = esPublico ? undefined : request.user?.sessionId;

    if (!this.csrf.verificar(token, sessionId)) {
      throw new AppException(
        ERRORES.CSRF_INVALID,
        403,
        'La solicitud no pudo verificarse. Recargue la página e intente nuevamente.',
      );
    }

    return true;
  }
}
