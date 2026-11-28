import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REPRESENTACION_REPOSITORY } from '../../application/ports/tokens';
import type { RepresentacionRepository } from '../../application/ports/representacion.repository';
import { OBJECT_SCOPE_KEY, type ObjectScopeMetadata } from '../decorators/object-scope.decorator';
import type { RequestConUsuario } from '../types/authenticated-user';

type RequestConRecursos = FastifyRequest & RequestConUsuario;

/**
 * Resuelve el alcance de objeto (SELF / REPRESENTED / ASSIGNED) antes de llegar al
 * controlador. La denegación es genérica para no filtrar la existencia del recurso.
 */
@Injectable()
export class ObjectOwnerGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(REPRESENTACION_REPOSITORY)
    private readonly representaciones: RepresentacionRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const metadata = this.reflector.getAllAndOverride<ObjectScopeMetadata | undefined>(
      OBJECT_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!metadata) return true;

    const request = context.switchToHttp().getRequest<RequestConRecursos>();
    const usuario = request.user;
    if (!usuario) {
      throw new AppException(ERRORES.UNAUTHENTICATED, 401, 'Sesión inválida o expirada.');
    }

    const pacienteId = this.extraerRecursoId(request, metadata.param);
    if (!pacienteId) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El recurso solicitado no existe.');
    }

    if (metadata.scope === 'SELF') {
      if (pacienteId === usuario.id) return true;

      // Si no es el titular directo, verificar si cuenta con representación activa
      const representacion = await this.representaciones.findActive(pacienteId, usuario.id);
      if (representacion?.estaVigente(new Date())) return true;

      // Responder 404 genérico para evitar enumeración de pacientes ajenos
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El recurso solicitado no existe.');
    }

    if (metadata.scope === 'REPRESENTED') {
      const representacion = await this.representaciones.findActive(pacienteId, usuario.id);
      if (representacion?.estaVigente(new Date())) return true;
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El recurso solicitado no existe.');
    }

    // Personal administrativo de admisión o TI con facultades de gestión
    if (usuario.roles.includes('AGENTE_ADMISION') || usuario.roles.includes('ADMINISTRADOR')) {
      return true;
    }

    throw new AppException(ERRORES.NOT_FOUND, 404, 'El recurso solicitado no existe.');
  }

  private extraerRecursoId(request: RequestConRecursos, param: string): string | undefined {
    const params = request.params as Record<string, unknown>;
    const body = request.body as Record<string, unknown> | undefined;
    const query = request.query as Record<string, unknown>;
    const candidato = params[param] ?? body?.[param] ?? query[param];
    return typeof candidato === 'string' && candidato.length > 0 ? candidato : undefined;
  }
}
