import type { TipoRecursoAuditoria } from '../../domain/entities/evento-auditoria';

export interface EntradaEventoAuditoria {
  tipoEvento: string;
  actorUsuarioId: string | null;
  actorRoles: readonly string[];
  accion: string;
  recursoTipo: TipoRecursoAuditoria;
  recursoId: string | null;
  resultado: 'SUCCESS' | 'DENIED' | 'ERROR';
  ipOrigen: string;
  userAgent: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditoriaServicePort {
  append(entrada: EntradaEventoAuditoria): Promise<void>;
}
