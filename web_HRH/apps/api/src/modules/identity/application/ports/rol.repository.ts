import type { RolCode } from '../../domain/entities/rol';

export interface RolRepository {
  listPermissionsByRoles(roles: readonly RolCode[]): Promise<string[]>;
  listAll(): Promise<Array<{ codigo: RolCode; nombre: string; descripcion: string }>>;
  findRolesByUser(userId: string): Promise<RolCode[]>;
  assignRoles(userId: string, roles: readonly RolCode[], assignedBy?: string): Promise<void>;
}
