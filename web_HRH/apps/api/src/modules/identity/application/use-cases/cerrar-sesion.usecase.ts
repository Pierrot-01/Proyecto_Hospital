import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/config/env.schema';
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

export interface CerrarSesionInput {
  sessionId: string;
  usuarioId: string;
  roles: string[];
  ip: string;
  userAgent: string | null;
}

@Injectable()
export class CerrarSesionUseCase {
  constructor(
    @Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository,
    @Inject(REVOCATION_LIST) private readonly revocaciones: RevocationList,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(input: CerrarSesionInput): Promise<void> {
    const ahora = this.reloj.ahora();
    const sesion = await this.sesiones.findById(input.sessionId);

    if (sesion && sesion.usuarioId === input.usuarioId) {
      await this.sesiones.markStatus(sesion.id, 'CERRADA', ahora, 'LOGOUT');
      const restante = Math.max(
        1,
        Math.floor((sesion.expiraAbsolutaEn.getTime() - ahora.getTime()) / 1000),
      );
      await this.revocaciones.revokeSession(
        sesion.id,
        Math.min(restante, this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true })),
      );
    }

    await this.auditoria.append({
      tipoEvento: 'LOGOUT',
      actorUsuarioId: input.usuarioId,
      actorRoles: input.roles,
      accion: 'LOGOUT',
      recursoTipo: 'SESSION',
      recursoId: input.sessionId,
      resultado: 'SUCCESS',
      ipOrigen: input.ip,
      userAgent: input.userAgent,
      metadata: {},
    });
  }
}
