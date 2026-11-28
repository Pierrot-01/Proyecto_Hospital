import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  ApproveRepresentationRequestSchema,
  CreateRepresentationRequestSchema,
  RejectRepresentationRequestSchema,
  RepresentationListQuerySchema,
  RevokeRepresentationRequestSchema,
  type ApproveRepresentationRequest,
  type CreateRepresentationRequest,
  type RejectRepresentationRequest,
  type RepresentationListResponse,
  type RepresentationSummary,
} from '@hhrh/contracts';
import { ZodValidationPipe } from '../../../../shared/http/zod-validation.pipe';
import { CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission } from '../decorators/require-permission.decorator';
import { Roles } from '../decorators/roles.decorator';
import type { UsuarioAutenticado } from '../types/authenticated-user';
import { GestionarRepresentacionUseCase } from '../../application/use-cases/gestionar-representacion.usecase';
import type { Representacion } from '../../domain/entities/representacion';
import type { PacientePort } from '../../application/ports/paciente.port';
import type { RepresentacionRepository } from '../../application/ports/representacion.repository';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import {
  PACIENTE_PORT,
  REPRESENTACION_REPOSITORY,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';

function userAgentDe(req: FastifyRequest): string | null {
  const valor = req.headers['user-agent'];
  return typeof valor === 'string' ? valor.slice(0, 400) : null;
}

@Controller('representations')
export class RepresentationsController {
  constructor(
    @Inject(GestionarRepresentacionUseCase)
    private readonly gestionar: GestionarRepresentacionUseCase,
    @Inject(REPRESENTACION_REPOSITORY)
    private readonly representaciones: RepresentacionRepository,
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarios: UsuarioRepository,
    @Inject(PACIENTE_PORT)
    private readonly pacientes: PacientePort,
  ) {}

  private async aSummary(rep: Representacion): Promise<RepresentationSummary> {
    const tieneConstancia = Boolean(
      rep.referenciaVerificacion && rep.referenciaVerificacion.trim().length > 0,
    );
    const hasEvidence = tieneConstancia || (await this.representaciones.hasEvidence(rep.id));

    return {
      id: rep.id,
      patientId: rep.pacienteId,
      representativeUserId: rep.representanteUsuarioId,
      status: rep.estado,
      scopes: rep.alcances,
      startsAt: rep.iniciaEn ? rep.iniciaEn.toISOString() : null,
      endsAt: rep.finalizaEn ? rep.finalizaEn.toISOString() : null,
      grantedBy: rep.otorgadoPor,
      revokedBy: rep.revocadoPor,
      revokedAt: rep.revocadaEn ? rep.revocadaEn.toISOString() : null,
      rejectionReason: rep.motivoRechazo,
      hasEvidence,
      createdAt: rep.creadaEn.toISOString(),
      updatedAt: rep.actualizadaEn.toISOString(),
    };
  }

  @Get()
  @Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION', 'ADMINISTRADOR')
  async list(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() queryRaw: Record<string, unknown>,
  ): Promise<RepresentationListResponse> {
    const query = RepresentationListQuerySchema.parse(queryRaw ?? {});

    const resultado = await this.representaciones.list({
      usuarioId: usuario.id,
      roles: usuario.roles,
      ...(query.status !== undefined ? { estado: query.status } : {}),
      ...(query.patientId !== undefined ? { pacienteId: query.patientId } : {}),
      page: query.page,
      pageSize: query.pageSize,
    });

    const items = await Promise.all(resultado.items.map((rep) => this.aSummary(rep)));

    return {
      items,
      page: query.page,
      pageSize: query.pageSize,
      total: resultado.total,
    };
  }

  @Get(':id')
  @Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION', 'ADMINISTRADOR')
  async getById(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id') id: string,
  ): Promise<RepresentationSummary> {
    const rep = await this.representaciones.findById(id);
    if (!rep) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El recurso solicitado no existe.');
    }

    const esGestor =
      usuario.roles.includes('AGENTE_ADMISION') || usuario.roles.includes('ADMINISTRADOR');
    if (!esGestor) {
      const paciente = await this.pacientes.findById(rep.pacienteId);
      const esTitular = Boolean(paciente?.userId && paciente.userId === usuario.id);
      const esRepresentante = rep.representanteUsuarioId === usuario.id;
      if (!esTitular && !esRepresentante) {
        throw new AppException(ERRORES.NOT_FOUND, 404, 'El recurso solicitado no existe.');
      }
    }

    return this.aSummary(rep);
  }

  @Post()
  @Roles('PACIENTE', 'AGENTE_ADMISION')
  async create(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Body(new ZodValidationPipe(CreateRepresentationRequestSchema))
    body: CreateRepresentationRequest,
  ): Promise<RepresentationSummary> {
    const representante = await this.usuarios.findByDocument(
      body.representativeDocumentType,
      body.representativeDocumentNumber,
    );

    if (!representante) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        404,
        'No se encontró una cuenta de usuario activa para el representante indicado.',
      );
    }

    const rep = await this.gestionar.otorgar({
      pacienteId: body.patientId,
      representanteUsuarioId: representante.id,
      alcances: body.scopes,
      startsAt: new Date(body.startsAt),
      endsAt: new Date(body.endsAt),
      solicitadoPor: usuario.id,
      actorRoles: usuario.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
    });

    return this.aSummary(rep);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermission('representation:approve')
  async approve(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ApproveRepresentationRequestSchema))
    body: ApproveRepresentationRequest,
  ): Promise<RepresentationSummary> {
    const rep = await this.gestionar.aprobar({
      representacionId: id,
      aprobadoPor: usuario.id,
      constanciaReferencia: body.verificationReference,
      startsAt: new Date(body.startsAt),
      endsAt: new Date(body.endsAt),
      actorRoles: usuario.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
    });

    return this.aSummary(rep);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermission('representation:approve')
  async reject(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(RejectRepresentationRequestSchema))
    body: RejectRepresentationRequest,
  ): Promise<RepresentationSummary> {
    const rep = await this.gestionar.rechazar({
      representacionId: id,
      rechazadoPor: usuario.id,
      motivo: body.reason,
      actorRoles: usuario.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
    });

    return this.aSummary(rep);
  }

  @Post(':id/revoke')
  @HttpCode(200)
  @Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION', 'ADMINISTRADOR')
  async revoke(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body() bodyRaw?: unknown,
  ): Promise<RepresentationSummary> {
    let reason: string | null = null;
    if (
      bodyRaw !== undefined &&
      bodyRaw !== null &&
      typeof bodyRaw === 'object' &&
      Object.keys(bodyRaw).length > 0
    ) {
      const parsed = RevokeRepresentationRequestSchema.parse(bodyRaw);
      reason = parsed.reason;
    }

    const revocada = await this.gestionar.revocar({
      representacionId: id,
      revocadoPor: usuario.id,
      motivo: reason,
      actorRoles: usuario.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
    });

    return this.aSummary(revocada);
  }
}
