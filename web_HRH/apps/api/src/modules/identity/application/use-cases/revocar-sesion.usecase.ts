import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../application/ports/auditoria.service.port';
import type { Reloj } from '../../application/ports/reloj.port';
import type { RevocationList } from '../../application/ports/revocation-list.port';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import {
  AUDITORIA_SERVICE,
  RELOJ,
  REVOCATION_LIST,
  SESION_REPOSITORY,
} from '../../application/ports/tokens';

export interface RevocarSesionInput {
  actorUsuarioId: string;
  actorRoles: readonly string[];
  objetivoSessionId: string;
  ip: string;
  userAgent: string | null;
}

@Injectable()
export class RevocarSesionUseCase {
  constructor(
    @Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository,
    @Inject(REVOCATION_LIST) private readonly revocaciones: RevocationList,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(input: RevocarSesionInput): Promise<void> {
    const ahora = this.reloj.ahora();
    const sesion = await this.sesiones.findById(input.objetivoSessionId);
    if (!sesion) {
      throw new AppException(ERRORES.NOT_FOUND, HttpStatus.NOT_FOUND, 'El recurso solicitado no existe.');
    }

    const esPropia = sesion.usuarioId === input.actorUsuarioId;
    if (!esPropia) {
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        HttpStatus.FORBIDDEN,
        'No tiene permisos para realizar esta operación.',
      );
    }

    await this.sesiones.markStatus(sesion.id, 'REVOCADA', ahora, 'REVOCADA_POR_USUARIO');
    const restante = Math.max(
      1,
      Math.floor((sesion.expiraAbsolutaEn.getTime() - ahora.getTime()) / 1000),
    );
    await this.revocaciones.revokeSession(
      sesion.id,
      Math.min(restante, this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true })),
    );

    await this.auditoria.append({
      tipoEvento: 'SESSION_REVOKED',
      actorUsuarioId: input.actorUsuarioId,
      actorRoles: input.actorRoles,
      accion: 'SESSION_REVOKE',
      recursoTipo: 'SESSION',
      recursoId: sesion.id,
      resultado: 'SUCCESS',
      ipOrigen: input.ip,
      userAgent: input.userAgent,
      metadata: { usuario_objetivo: sesion.usuarioId },
    });
  }
}
