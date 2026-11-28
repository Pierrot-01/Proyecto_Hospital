import type { RolCode } from '../../domain/entities/rol';
import type { EstadoUsuario, Usuario } from '../../domain/entities/usuario';
import type { TipoDocumento } from '../../domain/value-objects/documento-identidad';

export interface FiltroUsuarios {
  status?: EstadoUsuario | undefined;
  role?: RolCode | undefined;
  q?: string | undefined;
  page: number;
  pageSize: number;
}

export interface UsuarioRepository {
  findById(id: string): Promise<Usuario | null>;
  findByDocument(tipo: TipoDocumento, numero: string): Promise<Usuario | null>;
  findByEmail(email: string): Promise<Usuario | null>;
  findRoles(userId: string): Promise<RolCode[]>;
  create(usuario: Usuario): Promise<void>;
  save(usuario: Usuario): Promise<void>;
  updatePasswordHash(userId: string, hash: string, ahora: Date): Promise<void>;
  countActiveAdmins(): Promise<number>;
  list(filtro: FiltroUsuarios): Promise<{ items: Array<{ usuario: Usuario; roles: RolCode[] }>; total: number }>;
}
