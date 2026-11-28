import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type { RolCode } from '../../domain/entities/rol';
import type { RolRepository } from '../../application/ports/rol.repository';
import { rolePermissions, roles, userRoles } from './schema';

@Injectable()
export class RolDrizzleRepository implements RolRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async listPermissionsByRoles(rolesCodes: readonly RolCode[]): Promise<string[]> {
    if (rolesCodes.length === 0) return [];
    const filas = await this.db
      .select({ codigo: rolePermissions.permissionCode })
      .from(rolePermissions)
      .where(inArray(rolePermissions.roleCode, [...rolesCodes]));
    return [...new Set(filas.map((fila) => fila.codigo))].sort();
  }

  async listAll(): Promise<Array<{ codigo: RolCode; nombre: string; descripcion: string }>> {
    const filas = await this.db.select().from(roles).orderBy(roles.code);
    return filas.map((fila) => ({
      codigo: fila.code as RolCode,
      nombre: fila.name,
      descripcion: fila.description,
    }));
  }

  async findRolesByUser(userId: string): Promise<RolCode[]> {
    const filas = await this.db
      .select({ roleCode: userRoles.roleCode })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    return filas.map((fila) => fila.roleCode as RolCode);
  }

  async assignRoles(userId: string, rolesCodes: readonly RolCode[], assignedBy?: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(userRoles).where(eq(userRoles.userId, userId));
      if (rolesCodes.length > 0) {
        await tx.insert(userRoles).values(
          rolesCodes.map((code) => ({
            userId,
            roleCode: code,
            assignedBy: assignedBy ?? null,
            assignedAt: new Date(),
          })),
        );
      }
    });
  }
}
