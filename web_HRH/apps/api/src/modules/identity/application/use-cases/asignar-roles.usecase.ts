import { Inject, Injectable } from '@nestjs/common';
import type { UserSummary } from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { RolCode } from '../../domain/entities/rol';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work.port';
import type { Reloj } from '../ports/reloj.port';
import { IDENTITY_UNIT_OF_WORK, RELOJ } from '../ports/tokens';
import { usuarioAUserSummary } from './crear-usuario.usecase';

export interface AsignarRolesInput {
  userId: string;
  roles: RolCode[];
  actorUserId: string;
  actorRoles: string[];
  ipOrigin: string;
  userAgent?: string | null;
  accionAuditoria?: 'ASIGNAR_ROLES' | 'RETIRAR_ROL';
}

@Injectable()
export class AsignarRolesUseCase {
  constructor(
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork,
    @Inject(RELOJ)
    private readonly reloj: Reloj,
  ) {}

  async execute(input: AsignarRolesInput): Promise<UserSummary> {
    if (!input.roles || input.roles.length === 0) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Toda cuenta debe conservar al menos un rol predefinido asignado.',
      );
    }

    const rolesUnicos = [...new Set(input.roles)];
    const ahora = this.reloj.ahora();

    return this.unitOfWork.execute(async (tx) => {
      // Orden de bloqueo determinista: 1) Administradores activos, 2) Usuario objetivo
      const adminIdsActivos = await tx.lockActiveAdmins(ahora);
      const usuario = await tx.usuarios.findByIdForUpdate(input.userId);
      if (!usuario) {
        throw new AppException(ERRORES.NOT_FOUND, 404, 'El usuario especificado no fue encontrado.');
      }

      const rolesActuales = await tx.usuarios.findRoles(usuario.id);

      // Protección atómica del último administrador activo (FR-029, data-model.md §2.5 y Escenario 4 de US5)
      const pierdeRolAdmin =
        rolesActuales.includes('ADMINISTRADOR') && !rolesUnicos.includes('ADMINISTRADOR');

      if (pierdeRolAdmin && usuario.puedeAutenticarse(ahora)) {
        const restantes = adminIdsActivos.filter((id) => id !== usuario.id);
        if (restantes.length === 0) {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            'No se puede retirar el rol de administrador al último administrador activo del sistema.',
          );
        }
      }

      await tx.roles.assignRoles(usuario.id, rolesUnicos, input.actorUserId);

      const rolesRemovidos = rolesActuales.filter((r) => !rolesUnicos.includes(r));
      const rolesAgregados = rolesUnicos.filter((r) => !rolesActuales.includes(r));
      const tipoEvento =
        input.accionAuditoria === 'RETIRAR_ROL' ||
        (rolesRemovidos.length > 0 && rolesAgregados.length === 0)
          ? 'ROLE_REVOKED'
          : 'ROLE_ASSIGNED';

      await tx.auditoria.append({
        tipoEvento,
        actorUsuarioId: input.actorUserId,
        actorRoles: input.actorRoles,
        accion: input.accionAuditoria ?? 'ASIGNAR_ROLES',
        recursoTipo: 'USER',
        recursoId: usuario.id,
        resultado: 'SUCCESS',
        ipOrigen: input.ipOrigin,
        userAgent: input.userAgent ?? null,
        metadata: {
          rolesAnteriores: rolesActuales,
          rolesNuevos: rolesUnicos,
          rolesAgregados,
          rolesRemovidos,
        },
      });

      return usuarioAUserSummary(usuario, rolesUnicos);
    });
  }
}
