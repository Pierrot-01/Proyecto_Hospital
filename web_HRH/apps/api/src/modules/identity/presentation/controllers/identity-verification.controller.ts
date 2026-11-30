import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  RejectIdentityVerificationSchema,
  type IdentityVerificationFiles,
  type IdentityVerificationItem,
  type MyIdentityVerification,
  type RejectIdentityVerification,
} from '@hhrh/contracts';
import { ZodValidationPipe } from '../../../../shared/http/zod-validation.pipe';
import {
  VerificacionIdentidadUseCase,
  type ContextoActor,
} from '../../application/use-cases/verificacion-identidad.usecase';
import { CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission } from '../decorators/require-permission.decorator';
import { Roles } from '../decorators/roles.decorator';
import { parsearFotosVerificacion } from '../multipart/verificacion-multipart.parser';
import type { UsuarioAutenticado } from '../types/authenticated-user';

function contexto(usuario: UsuarioAutenticado, request: FastifyRequest): ContextoActor {
  const agente = request.headers['user-agent'];
  return {
    userId: usuario.id,
    roles: usuario.roles,
    ipOrigin: request.ip,
    userAgent: typeof agente === 'string' ? agente.slice(0, 400) : null,
  };
}

/** Spec 008 · HU-R4 y HU-R5: verificación de identidad para acceder a resultados (N1 → N2). */
@Controller('identity-verification')
export class IdentityVerificationController {
  constructor(
    @Inject(VerificacionIdentidadUseCase) private readonly verificacion: VerificacionIdentidadUseCase,
  ) {}

  // --------------------------------------------------------------- Paciente
  @Get('me')
  @Roles('PACIENTE', 'REPRESENTANTE')
  @RequirePermission('identity:request')
  miEstado(@CurrentUser() usuario: UsuarioAutenticado): Promise<MyIdentityVerification> {
    return this.verificacion.miEstado(usuario.id);
  }

  @Post()
  @HttpCode(201)
  @Roles('PACIENTE', 'REPRESENTANTE')
  @RequirePermission('identity:request')
  async solicitar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() request: FastifyRequest,
  ): Promise<MyIdentityVerification> {
    const fotos = await parsearFotosVerificacion(request);
    return this.verificacion.solicitar(contexto(usuario, request), fotos);
  }

  // --------------------------------------------------------------- Admisión
  @Get('pending')
  @Roles('AGENTE_ADMISION')
  @RequirePermission('identity:verify')
  pendientes(): Promise<IdentityVerificationItem[]> {
    return this.verificacion.listarPendientes();
  }

  @Get(':id/files')
  @Roles('AGENTE_ADMISION')
  @RequirePermission('identity:verify')
  archivos(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() request: FastifyRequest,
  ): Promise<IdentityVerificationFiles> {
    return this.verificacion.archivos(id, contexto(usuario, request));
  }

  @Post(':id/approve')
  @HttpCode(204)
  @Roles('AGENTE_ADMISION')
  @RequirePermission('identity:verify')
  async aprobar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.verificacion.aprobar(id, contexto(usuario, request));
  }

  @Post(':id/reject')
  @HttpCode(204)
  @Roles('AGENTE_ADMISION')
  @RequirePermission('identity:verify')
  async rechazar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(RejectIdentityVerificationSchema)) body: RejectIdentityVerification,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.verificacion.rechazar(id, body.reason, contexto(usuario, request));
  }
}
