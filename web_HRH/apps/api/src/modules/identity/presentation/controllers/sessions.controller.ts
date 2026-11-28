import { Controller, Delete, Get, HttpCode, Param, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { SessionListResponse } from '@hhrh/contracts';
import { CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission } from '../decorators/require-permission.decorator';
import { ListarSesionesUseCase } from '../../application/use-cases/listar-sesiones.usecase';
import { RevocarSesionUseCase } from '../../application/use-cases/revocar-sesion.usecase';
import type { UsuarioAutenticado } from '../types/authenticated-user';

@Controller('auth/sessions')
export class SessionsController {
  constructor(
    private readonly listar: ListarSesionesUseCase,
    private readonly revocar: RevocarSesionUseCase,
  ) {}

  @Get()
  @RequirePermission('session:read:self')
  async list(@CurrentUser() usuario: UsuarioAutenticado): Promise<SessionListResponse> {
    const sesiones = await this.listar.execute({
      usuarioId: usuario.id,
      sessionIdActual: usuario.sessionId,
    });
    return {
      items: sesiones.map(({ sesion, actual }) => ({
        id: sesion.id,
        createdAt: sesion.creadaEn.toISOString(),
        lastSeenAt: sesion.ultimoUsoEn.toISOString(),
        absoluteExpiresAt: sesion.expiraAbsolutaEn.toISOString(),
        ipOrigin: sesion.ipOrigen,
        userAgent: sesion.userAgent,
        current: actual,
      })),
    };
  }

  @Delete(':sessionId')
  @HttpCode(204)
  @RequirePermission('session:revoke:self')
  async revoke(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('sessionId') sessionId: string,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.revocar.execute({
      actorUsuarioId: usuario.id,
      actorRoles: usuario.roles,
      objetivoSessionId: sessionId,
      ip: request.ip,
      userAgent:
        typeof request.headers['user-agent'] === 'string'
          ? request.headers['user-agent'].slice(0, 400)
          : null,
    });
  }
}
