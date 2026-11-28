import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { RolCode } from '../../domain/entities/rol';
import { Usuario } from '../../domain/entities/usuario';
import type { TipoDocumento } from '../../domain/value-objects/documento-identidad';
import type { FiltroUsuarios, UsuarioRepository } from '../../application/ports/usuario.repository';
import { roles, userRoles, users } from './schema';

type FilaUsuario = typeof users.$inferSelect;

function mapear(fila: FilaUsuario): Usuario {
  return new Usuario({
    id: fila.id,
    tipoDocumento: fila.documentType as TipoDocumento,
    numeroDocumento: fila.documentNumber,
    nombres: fila.firstName,
    apellidos: fila.lastName,
    email: fila.email,
    telefono: fila.phone,
    passwordHash: fila.passwordHash,
    estado: fila.status,
    intentosFallidos: fila.failedAttempts,
    ultimoFalloEn: fila.lastFailedAt,
    bloqueadoHasta: fila.lockedUntil,
    passwordCambiadoEn: fila.passwordChangedAt,
    ultimoAccesoEn: fila.lastLoginAt,
    creadoEn: fila.createdAt,
    actualizadoEn: fila.updatedAt,
    version: fila.version,
  });
}

@Injectable()
export class UsuarioDrizzleRepository implements UsuarioRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string): Promise<Usuario | null> {
    const [fila] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return fila ? mapear(fila) : null;
  }

  async findByIdForUpdate(id: string): Promise<Usuario | null> {
    const [fila] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .for('update')
      .limit(1);
    return fila ? mapear(fila) : null;
  }

  async findByDocument(tipo: TipoDocumento, numero: string): Promise<Usuario | null> {
    const [fila] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.documentType, tipo), eq(users.documentNumber, numero.toUpperCase())))
      .limit(1);
    return fila ? mapear(fila) : null;
  }

  async findByEmail(email: string): Promise<Usuario | null> {
    const [fila] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase().trim()))
      .limit(1);
    return fila ? mapear(fila) : null;
  }

  async findRoles(userId: string): Promise<RolCode[]> {
    const filas = await this.db
      .select({ roleCode: userRoles.roleCode })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    return filas.map((fila) => fila.roleCode as RolCode);
  }

  async create(usuario: Usuario): Promise<void> {
    await this.db.insert(users).values({
      id: usuario.id,
      documentType: usuario.tipoDocumento,
      documentNumber: usuario.numeroDocumento,
      firstName: usuario.nombres,
      lastName: usuario.apellidos,
      email: usuario.email,
      phone: usuario.telefono,
      passwordHash: usuario.passwordHash,
      status: usuario.estado,
      failedAttempts: usuario.intentosFallidos,
      lastFailedAt: usuario.ultimoFalloEn,
      lockedUntil: usuario.bloqueadoHasta,
      passwordChangedAt: null,
      lastLoginAt: usuario.ultimoAccesoEn,
      createdAt: usuario.creadoEn,
      updatedAt: usuario.actualizadoEn,
      version: usuario.version,
    });
  }

  async save(usuario: Usuario): Promise<void> {
    const resultado = await this.db
      .update(users)
      .set({
        firstName: usuario.nombres,
        lastName: usuario.apellidos,
        email: usuario.email,
        phone: usuario.telefono,
        passwordHash: usuario.passwordHash,
        status: usuario.estado,
        failedAttempts: usuario.intentosFallidos,
        lastFailedAt: usuario.ultimoFalloEn,
        lockedUntil: usuario.bloqueadoHasta,
        passwordChangedAt: usuario.passwordCambiadoEn,
        lastLoginAt: usuario.ultimoAccesoEn,
        updatedAt: usuario.actualizadoEn,
        version: usuario.version,
      })
      .where(and(eq(users.id, usuario.id), eq(users.version, usuario.version - 1)))
      .returning({ id: users.id });

    if (resultado.length === 0) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        'Conflicto de concurrencia al actualizar el usuario.',
      );
    }
  }

  async updatePasswordHash(userId: string, hash: string, ahora: Date): Promise<void> {
    await this.db
      .update(users)
      .set({
        passwordHash: hash,
        passwordChangedAt: ahora,
        updatedAt: ahora,
        version: sql`${users.version} + 1`,
      })
      .where(eq(users.id, userId));
  }

  async countActiveAdmins(): Promise<number> {
    const [fila] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(userRoles)
      .innerJoin(users, eq(users.id, userRoles.userId))
      .innerJoin(roles, eq(roles.code, userRoles.roleCode))
      .where(and(eq(userRoles.roleCode, 'ADMINISTRADOR'), eq(users.status, 'ACTIVO')));
    return fila?.total ?? 0;
  }

  async list(filtro: FiltroUsuarios): Promise<{ items: Array<{ usuario: Usuario; roles: RolCode[] }>; total: number }> {
    const condiciones = [];
    if (filtro.status) {
      condiciones.push(eq(users.status, filtro.status));
    }
    if (filtro.q) {
      const query = `%${filtro.q}%`;
      condiciones.push(
        or(
          ilike(users.firstName, query),
          ilike(users.lastName, query),
          ilike(users.documentNumber, query),
          ilike(users.email, query),
        ),
      );
    }
    if (filtro.role) {
      condiciones.push(
        inArray(
          users.id,
          this.db
            .select({ userId: userRoles.userId })
            .from(userRoles)
            .where(eq(userRoles.roleCode, filtro.role)),
        ),
      );
    }

    const where = condiciones.length > 0 ? and(...condiciones) : undefined;
    const [conteo] = await this.db.select({ total: sql<number>`count(*)::int` }).from(users).where(where);
    const total = conteo?.total ?? 0;
    const offset = (filtro.page - 1) * filtro.pageSize;

    const filas = await this.db
      .select()
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(filtro.pageSize)
      .offset(offset);

    const items = await Promise.all(
      filas.map(async (f) => {
        const u = mapear(f);
        const rolesList = await this.findRoles(u.id);
        return { usuario: u, roles: rolesList };
      }),
    );

    return { items, total };
  }
}
