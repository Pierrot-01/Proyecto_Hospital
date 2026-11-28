import type {
  AlcanceRepresentacion,
  EstadoRepresentacion,
  Representacion,
} from '../../domain/entities/representacion';

export interface FiltroRepresentacion {
  usuarioId: string;
  roles: string[];
  estado?: EstadoRepresentacion;
  pacienteId?: string;
  page: number;
  pageSize: number;
}

export interface RepresentacionRepository {
  create(representacion: Representacion): Promise<void>;
  findById(id: string): Promise<Representacion | null>;
  findActive(pacienteId: string, representanteUsuarioId: string): Promise<Representacion | null>;
  update(representacion: Representacion): Promise<void>;
  list(filtro: FiltroRepresentacion): Promise<{ items: Representacion[]; total: number }>;
  expireDue(ahora: Date): Promise<Representacion[]>;
  addScopes(representacionId: string, alcances: readonly AlcanceRepresentacion[]): Promise<void>;
  listScopes(representacionId: string): Promise<AlcanceRepresentacion[]>;
  hasEvidence(representacionId: string): Promise<boolean>;
}
