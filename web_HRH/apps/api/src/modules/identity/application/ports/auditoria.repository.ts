import type { EventoAuditoria } from '../../domain/entities/evento-auditoria';

export interface FiltroAuditoria {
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

export interface AuditoriaRepository {
  append(evento: EventoAuditoria): Promise<void>;
  lastHash(): Promise<string | null>;
  findVisible(
    filtro: FiltroAuditoria,
  ): Promise<{ items: EventoAuditoria[]; total: number }>;
  findVisibleById(auditorUsuarioId: string, eventoId: string): Promise<EventoAuditoria | null>;
  listAll(): Promise<EventoAuditoria[]>;
}
