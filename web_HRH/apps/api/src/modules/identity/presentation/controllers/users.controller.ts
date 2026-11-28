import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  AssignRolesRequestSchema,
  CreateUserRequestSchema,
  RoleCodeSchema,
  UpdateUserRequestSchema,
  type AssignRolesRequest,
  type CreateUserRequest,
  type RoleCode,
  type UpdateUserRequest,
  type UserListResponse,
  type UserStatus,
  type UserSummary,
} from '@hhrh/contracts';
import { ZodValidationPipe } from '../../../../shared/http/zod-validation.pipe';
import { CurrentUser } from '../decorators/current-user.decorator';
import { RequirePermission } from '../decorators/require-permission.decorator';
import type { UsuarioAutenticado } from '../types/authenticated-user';
import {
  CrearUsuarioUseCase,
  usuarioAUserSummary,
} from '../../application/use-cases/crear-usuario.usecase';
import { AsignarRolesUseCase } from '../../application/use-cases/asignar-roles.usecase';
import { ActualizarUsuarioUseCase } from '../../application/use-cases/actualizar-usuario.usecase';
import { ListarUsuariosUseCase } from '../../application/use-cases/listar-usuarios.usecase';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import type { RevocationList } from '../../application/ports/revocation-list.port';
import type { AuditoriaServicePort } from '../../application/ports/auditoria.service.port';
import type { Reloj } from '../../application/ports/reloj.port';
import {
  AUDITORIA_SERVICE,
  RELOJ,
  REVOCATION_LIST,
  SESION_REPOSITORY,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';

function userAgentDe(req: FastifyRequest): string | null {
  const valor = req.headers['user-agent'];
  return typeof valor === 'string' ? valor.slice(0, 400) : null;
}

@Controller('users')
export class UsersController {
  constructor(
    @Inject(CrearUsuarioUseCase)
    private readonly crearUsuario: CrearUsuarioUseCase,
    @Inject(AsignarRolesUseCase)
    private readonly asignarRoles: AsignarRolesUseCase,
    @Inject(ActualizarUsuarioUseCase)
    private readonly actualizarUsuario: ActualizarUsuarioUseCase,
    @Inject(ListarUsuariosUseCase)
    private readonly listarUsuarios: ListarUsuariosUseCase,
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarios: UsuarioRepository,
    @Inject(SESION_REPOSITORY)
    private readonly sesiones: SesionRepository,
    @Inject(REVOCATION_LIST)
    private readonly revocationList: RevocationList,
    @Inject(AUDITORIA_SERVICE)
    private readonly auditService: AuditoriaServicePort,
    @Inject(RELOJ)
    private readonly reloj: Reloj,
  ) {}

  @Post()
  @RequirePermission('user:manage')
  async create(
    @CurrentUser() actor: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Body(new ZodValidationPipe(CreateUserRequestSchema)) body: CreateUserRequest,
  ): Promise<UserSummary> {
    return this.crearUsuario.execute({
      request: body,
      actorUserId: actor.id,
      actorRoles: actor.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
    });
  }

  @Get()
  @RequirePermission('user:manage')
  async list(
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
    @Query('status') status?: string,
    @Query('role') role?: string,
    @Query('q') q?: string,
  ): Promise<UserListResponse> {
    const page = Math.max(1, Number(pageRaw) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(pageSizeRaw) || 20));

    return this.listarUsuarios.execute({
      page,
      pageSize,
      status: status ? (status as UserStatus) : undefined,
      role: role ? (role as RoleCode) : undefined,
      q,
    });
  }

  @Get(':id')
  @RequirePermission('user:manage')
  async getById(@Param('id') id: string): Promise<UserSummary> {
    const usuario = await this.usuarios.findById(id);
    if (!usuario) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El usuario solicitado no existe.');
    }
    const roles = await this.usuarios.findRoles(id);
    return usuarioAUserSummary(usuario, roles);
  }

  @Patch(':id')
  @RequirePermission('user:manage')
  async update(
    @CurrentUser() actor: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateUserRequestSchema)) body: UpdateUserRequest,
  ): Promise<UserSummary> {
    return this.actualizarUsuario.execute({
      userId: id,
      request: body,
      actorUserId: actor.id,
      actorRoles: actor.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
    });
  }

  @Put(':id/roles')
  @RequirePermission('role:assign')
  async assignUserRoles(
    @CurrentUser() actor: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(AssignRolesRequestSchema)) body: AssignRolesRequest,
  ): Promise<UserSummary> {
    return this.asignarRoles.execute({
      userId: id,
      roles: body.roles,
      actorUserId: actor.id,
      actorRoles: actor.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
      accionAuditoria: 'ASIGNAR_ROLES',
    });
  }

  @Delete(':id/roles/:roleCode')
  @HttpCode(204)
  @RequirePermission('role:assign')
  async removeUserRole(
    @CurrentUser() actor: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Param('roleCode') roleCodeRaw: string,
  ): Promise<void> {
    const roleCode = RoleCodeSchema.parse(roleCodeRaw);
    const usuario = await this.usuarios.findById(id);
    if (!usuario) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El usuario especificado no fue encontrado.');
    }
    const actuales = await this.usuarios.findRoles(id);
    if (!actuales.includes(roleCode)) {
      return;
    }
    const restantes = actuales.filter((r) => r !== roleCode);
    await this.asignarRoles.execute({
      userId: id,
      roles: restantes,
      actorUserId: actor.id,
      actorRoles: actor.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
      accionAuditoria: 'RETIRAR_ROL',
    });
  }

  @Post(':id/unlock')
  @HttpCode(204)
  @RequirePermission('user:manage')
  async unlockUser(
    @CurrentUser() actor: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
  ): Promise<void> {
    await this.actualizarUsuario.execute({
      userId: id,
      request: { status: 'ACTIVO' },
      actorUserId: actor.id,
      actorRoles: actor.roles,
      ipOrigin: req.ip,
      userAgent: userAgentDe(req),
    });
  }

  @Post(':id/revoke-sessions')
  @HttpCode(200)
  @RequirePermission('session:revoke:any')
  async revokeSessions(
    @CurrentUser() actor: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
  ): Promise<{ status: string; revokedCount: number }> {
    return this.ejecutarRevocacionSesiones(actor, req, id);
  }

  @Post(':id/sessions/revoke')
  @HttpCode(204)
  @RequirePermission('session:revoke:any')
  async revokeSessionsOpenApi(
    @CurrentUser() actor: UsuarioAutenticado,
    @Req() req: FastifyRequest,
    @Param('id') id: string,
  ): Promise<void> {
    await this.ejecutarRevocacionSesiones(actor, req, id);
  }

  private async ejecutarRevocacionSesiones(
    actor: UsuarioAutenticado,
    req: FastifyRequest,
    id: string,
  ): Promise<{ status: string; revokedCount: number }> {
    const usuario = await this.usuarios.findById(id);
    if (!usuario) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El usuario especificado no existe.');
    }

    const ahora = this.reloj.ahora();
    const activas = await this.sesiones.listActiveByUser(id);
    await this.sesiones.revokeAllByUser(id, ahora, 'ADMIN');

    for (const sesion of activas) {
      await this.revocationList.revokeSession(sesion.id, 8 * 3600);
    }

    await this.auditService.append({
      tipoEvento: 'SESSION_REVOKED',
      actorUsuarioId: actor.id,
      actorRoles: actor.roles,
      accion: 'REVOCAR_SESIONES_USUARIO',
      recursoTipo: 'SESSION',
      recursoId: id,
      resultado: 'SUCCESS',
      ipOrigen: req.ip,
      userAgent: userAgentDe(req),
      metadata: {
        sesionesRevocadas: activas.length,
      },
    });

    return { status: 'REVOKED', revokedCount: activas.length };
  }
}
