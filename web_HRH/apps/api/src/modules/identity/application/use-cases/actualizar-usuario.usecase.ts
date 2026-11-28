import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UpdateUserRequest, UserSummary } from '@hhrh/contracts';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { Correo } from '../../domain/value-objects/correo';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work.port';
import type { Reloj } from '../ports/reloj.port';
import type { RevocationList } from '../ports/revocation-list.port';
import type { TokenService } from '../ports/token-service.port';
import {
  IDENTITY_UNIT_OF_WORK,
  RELOJ,
  REVOCATION_LIST,
  TOKEN_SERVICE,
} from '../ports/tokens';
import { usuarioAUserSummary } from './crear-usuario.usecase';

export interface ActualizarUsuarioInput {
  userId: string;
  request: UpdateUserRequest;
  actorUserId: string;
  actorRoles: string[];
  ipOrigin: string;
  userAgent?: string | null;
}

@Injectable()
export class ActualizarUsuarioUseCase {
  constructor(
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork,
    @Inject(REVOCATION_LIST)
    private readonly revocationList: RevocationList,
    @Inject(TOKEN_SERVICE)
    private readonly tokenService: TokenService,
    @Inject(RELOJ)
    private readonly reloj: Reloj,
    @Inject(ConfigService)
    private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(input: ActualizarUsuarioInput): Promise<UserSummary> {
    const { request } = input;
    const ahora = this.reloj.ahora();
    const emailNormalizado =
      request.email === undefined
        ? undefined
        : request.email === null
          ? null
          : Correo.crear(request.email).direccion;

    const ttlSesionSegundos =
      this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true }) ?? 8 * 3600;
    const ttlResetMinutos =
      this.config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true }) ?? 30;

    let sesionesIdsARevocarEnRedis: string[] = [];

    let resumen!: UserSummary;
    try {
      resumen = await this.unitOfWork.execute(async (tx) => {
        // Orden de bloqueo determinista: 1) Administradores activos, 2) Usuario objetivo
        const adminIdsActivos = await tx.lockActiveAdmins(ahora);
        const usuario = await tx.usuarios.findByIdForUpdate(input.userId);
        if (!usuario) {
          throw new AppException(
            ERRORES.NOT_FOUND,
            404,
            'El usuario especificado no fue encontrado.',
          );
        }

        const roles = await tx.usuarios.findRoles(usuario.id);
        const estadoAnterior = usuario.estado;

        // Protección atómica del último administrador activo ante desactivación o bloqueo (FR-028, FR-029)
        if (
          request.status &&
          request.status !== usuario.estado &&
          ['INACTIVO', 'BLOQUEADO'].includes(request.status) &&
          roles.includes('ADMINISTRADOR') &&
          usuario.puedeAutenticarse(ahora)
        ) {
          const restantes = adminIdsActivos.filter((id) => id !== usuario.id);
          if (restantes.length === 0) {
            throw new AppException(
              ERRORES.CONFLICT,
              409,
              'No se puede suspender o desactivar al último administrador activo del sistema.',
            );
          }
        }

        if (emailNormalizado && emailNormalizado !== usuario.email) {
          const existenteEmail = await tx.usuarios.findByEmail(emailNormalizado);
          if (existenteEmail && existenteEmail.id !== usuario.id) {
            throw new AppException(
              ERRORES.CONFLICT,
              409,
              'No fue posible actualizar la cuenta porque el correo electrónico entra en conflicto con un registro existente.',
            );
          }
        }

        const conEstado = usuario.conDatosActualizados({
          nombres: request.firstName !== undefined ? request.firstName.trim() : usuario.nombres,
          apellidos: request.lastName !== undefined ? request.lastName.trim() : usuario.apellidos,
          email: emailNormalizado !== undefined ? emailNormalizado : usuario.email,
          telefono: request.phone !== undefined ? request.phone : usuario.telefono,
          ...(request.status !== undefined ? { estado: request.status } : {}),
          ahora,
        });

        // Entrega del mecanismo de primer acceso al activar una cuenta sin contraseña establecida (US5 Escenario 5, FR-006, Regla 10 Outbox)
        let enlaceAccesoInicialEncolado = false;
        if (
          estadoAnterior !== 'ACTIVO' &&
          conEstado.estado === 'ACTIVO' &&
          conEstado.passwordCambiadoEn === null
        ) {
          if (!conEstado.email) {
            throw new AppException(
              ERRORES.VALIDATION_ERROR,
              422,
              'Para activar una cuenta sin contraseña establecida se requiere un correo electrónico registrado para enviar el enlace de acceso de un solo uso.',
            );
          }

          const tokenUnSoloUso = randomBytes(32).toString('base64url');
          const expiraEn = new Date(ahora.getTime() + ttlResetMinutos * 60_000);

          await tx.tokensReset.create({
            id: randomUUID(),
            userId: conEstado.id,
            tokenHash: this.tokenService.hashRefresh(tokenUnSoloUso),
            requestedIp: input.ipOrigin,
            expiresAt: expiraEn,
            ahora,
          });

          await tx.outbox.enqueue('PASSWORD_RESET_REQUESTED', {
            usuario_id: conEstado.id,
            email: conEstado.email,
            token: tokenUnSoloUso,
            expira_en: expiraEn.toISOString(),
          });

          enlaceAccesoInicialEncolado = true;
        }

        // Cuando cambia el estado de la cuenta (inactivar, bloquear o reactivar), invalidar sesiones activas en la misma transacción (FR-004, data-model.md §2.1)
        if (request.status && request.status !== estadoAnterior) {
          const activas = await tx.sesiones.listActiveByUser(conEstado.id);
          sesionesIdsARevocarEnRedis = activas.map((s) => s.id);
          const motivoRevocacion =
            conEstado.estado === 'ACTIVO' ? 'ADMIN' : 'ACCOUNT_DISABLED';
          await tx.sesiones.revokeAllByUser(conEstado.id, ahora, motivoRevocacion);

          if (conEstado.estado !== 'ACTIVO') {
            await tx.tokensReset.invalidateActiveForUser(conEstado.id, ahora);
          }
        }

        await tx.usuarios.save(conEstado);

        await tx.auditoria.append({
          tipoEvento: 'ACCOUNT_STATUS_CHANGED',
          actorUsuarioId: input.actorUserId,
          actorRoles: input.actorRoles,
          accion: 'ACTUALIZAR_USUARIO',
          recursoTipo: 'USER',
          recursoId: conEstado.id,
          resultado: 'SUCCESS',
          ipOrigen: input.ipOrigin,
          userAgent: input.userAgent ?? null,
          metadata: {
            estadoAnterior,
            estadoNuevo: conEstado.estado,
            camposModificados: Object.keys(request),
            enlaceAccesoInicialEncolado,
          },
        });

        return usuarioAUserSummary(conEstado, roles);
      });
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }
      if ((error as { code?: string })?.code === '23505') {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          'No fue posible actualizar la cuenta porque el correo electrónico entra en conflicto con un registro existente.',
        );
      }
      throw error;
    }

    // Propagar revocaciones de sesión a Redis solo después de haberse confirmado el commit en PostgreSQL
    for (const sessionId of sesionesIdsARevocarEnRedis) {
      await this.revocationList.revokeSession(sessionId, ttlSesionSegundos);
    }

    return resumen;
  }
}
