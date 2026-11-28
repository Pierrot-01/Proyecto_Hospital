import { Inject, Injectable } from '@nestjs/common';
import type { AuditoriaRepository } from '../ports/auditoria.repository';
import { AUDITORIA_REPOSITORY } from '../ports/tokens';
import type { EventoAuditoria } from '../../domain/entities/evento-auditoria';

export interface ConsultarAuditoriaInput {
  auditorUsuarioId: string;
  desde?: Date | undefined;
  hasta?: Date | undefined;
  actorUsuarioId?: string | undefined;
  tipoEvento?: string | undefined;
  recursoTipo?: string | undefined;
  recursoId?: string | undefined;
  resultado?: string | undefined;
  page: number;
  pageSize: number;
}

@Injectable()
export class ConsultarAuditoriaUseCase {
  constructor(
    @Inject(AUDITORIA_REPOSITORY)
    private readonly repositorio: AuditoriaRepository,
  ) {}

  async ejecutar(
    input: ConsultarAuditoriaInput,
  ): Promise<{ items: EventoAuditoria[]; total: number }> {
    return this.repositorio.findVisible(input);
  }
}
