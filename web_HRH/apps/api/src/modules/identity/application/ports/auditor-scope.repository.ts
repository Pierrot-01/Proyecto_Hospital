import type {
  AlcanceAuditoria,
  TipoAlcanceAuditoria,
} from '../../domain/entities/alcance-auditoria';

export interface AuditorScopeRepository {
  listActive(auditorUsuarioId: string): Promise<AlcanceAuditoria[]>;
  create(input: {
    id: string;
    auditorUsuarioId: string;
    tipoAlcance: TipoAlcanceAuditoria;
    referencia: string;
    otorgadoPor: string | null;
    ahora: Date;
  }): Promise<AlcanceAuditoria>;
  revoke(id: string, ahora: Date): Promise<void>;
}
