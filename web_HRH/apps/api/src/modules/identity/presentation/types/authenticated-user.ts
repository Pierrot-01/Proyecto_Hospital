import type { RolCode } from '../../domain/entities/rol';

export interface UsuarioAutenticado {
  id: string;
  sessionId: string;
  roles: RolCode[];
  permissions: string[];
}

export interface RequestConUsuario {
  user?: UsuarioAutenticado;
}
