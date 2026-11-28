import {
  Controller,
  Get,
  Inject,
  Query,
} from '@nestjs/common';
import type {
  AuditEvent,
  AuditEventListResponse,
  AuditEventType,
  RoleCode,
} from '@hhrh/contracts';
import { CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission } from '../decorators/require-permission.decorator';
import { Roles } from '../decorators/roles.decorator';
import type { UsuarioAutenticado } from '../types/authenticated-user';
import { ConsultarAuditoriaUseCase } from '../../application/use-cases/consultar-auditoria.usecase';

@Controller('audit')
export class AuditController {
  constructor(
    @Inject(ConsultarAuditoriaUseCase)
    private readonly consultarAuditoria: ConsultarAuditoriaUseCase,
  ) {}

  @Get('events')
  @Roles('AUDITOR', 'ADMINISTRADOR')
  @RequirePermission('audit:read:scoped')
  async listEvents(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
    @Query('from') fromRaw?: string,
    @Query('to') toRaw?: string,
    @Query('actorUserId') actorUserId?: string,
    @Query('eventType') eventType?: string,
    @Query('resourceType') resourceType?: string,
    @Query('resourceId') resourceId?: string,
    @Query('result') result?: string,
  ): Promise<AuditEventListResponse> {
    const page = Math.max(1, Number(pageRaw) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(pageSizeRaw) || 20));

    const resultado = await this.consultarAuditoria.ejecutar({
      auditorUsuarioId: usuario.id,
      desde: fromRaw ? new Date(fromRaw) : undefined,
      hasta: toRaw ? new Date(toRaw) : undefined,
      actorUsuarioId: actorUserId,
      tipoEvento: eventType,
      recursoTipo: resourceType,
      recursoId: resourceId,
      resultado: result,
      page,
      pageSize,
    });

    const items: AuditEvent[] = resultado.items.map((evento) => ({
      id: evento.id,
      sequence: evento.secuencia,
      eventType: evento.tipoEvento as AuditEventType,
      actorUserId: evento.actorUsuarioId,
      actorRoles: evento.actorRoles as RoleCode[],
      action: evento.accion,
      resourceType: evento.recursoTipo,
      resourceId: evento.recursoId,
      result: evento.resultado,
      ipOrigin: evento.ipOrigen,
      userAgent: evento.userAgent,
      occurredAt: evento.ocurridoEn.toISOString(),
      metadata: evento.metadata,
      prevHash: evento.prevHash,
      hash: evento.hash,
    }));

    return {
      items,
      page,
      pageSize,
      total: resultado.total,
    };
  }
}
