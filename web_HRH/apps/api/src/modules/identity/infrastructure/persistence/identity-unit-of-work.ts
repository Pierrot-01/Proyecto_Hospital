import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type {
  IdentityTransaction,
  IdentityUnitOfWork,
} from '../../application/ports/identity-unit-of-work.port';
import type { Reloj } from '../../application/ports/reloj.port';
import { RELOJ } from '../../application/ports/tokens';
import { AuditService } from '../audit/audit.service';
import { AuditoriaDrizzleRepository } from './auditoria.drizzle-repository';
import { PasswordResetDrizzleRepository } from './password-reset.drizzle-repository';
import { RegistroDrizzleRepository } from './registro.drizzle-repository';
import { RepresentacionDrizzleRepository } from './representacion.drizzle-repository';
import { RolDrizzleRepository } from './rol.drizzle-repository';
import { SesionDrizzleRepository } from './sesion.drizzle-repository';
import { UsuarioDrizzleRepository } from './usuario.drizzle-repository';
import { userRoles, users } from './schema';

@Injectable()
export class IdentityDrizzleUnitOfWork implements IdentityUnitOfWork {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  execute<T>(operation: (tx: IdentityTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      const usuarios = new UsuarioDrizzleRepository(tx);
      const roles = new RolDrizzleRepository(tx);
      const sesiones = new SesionDrizzleRepository(tx);
      const tokensReset = new PasswordResetDrizzleRepository(tx);
      const representaciones = new RepresentacionDrizzleRepository(tx);
      const registro = new RegistroDrizzleRepository(tx);
      const auditoria = new AuditService(new AuditoriaDrizzleRepository(tx), this.reloj);

      return operation({
        async lockActiveAdmins(ahora: Date): Promise<string[]> {
          // Candado consultivo exclusivo para serializar sin interbloqueos toda operación que pueda alterar administradores activos
          await tx.execute(sql`SELECT pg_advisory_xact_lock(748295)`);

          // Bloqueo explícito de filas ADMINISTRADOR activas conforme a data-model.md §2.5
          const filas = await tx
            .select({ id: users.id })
            .from(users)
            .innerJoin(userRoles, eq(userRoles.userId, users.id))
            .where(
              and(
                eq(userRoles.roleCode, 'ADMINISTRADOR'),
                eq(users.status, 'ACTIVO'),
                sql`(${users.lockedUntil} IS NULL OR ${users.lockedUntil} <= ${ahora})`,
              ),
            )
            .for('update');

          return [...new Set(filas.map((f) => f.id))];
        },
        usuarios,
        roles,
        sesiones,
        tokensReset,
        representaciones,
        registro,
        outbox: {
          async enqueue(eventType: string, payload: Record<string, unknown>): Promise<void> {
            await tx.execute(
              sql`INSERT INTO outbox (event_type, payload) VALUES (${eventType}, ${JSON.stringify(payload)}::jsonb)`,
            );
          },
        },
        auditoria,
      });
    });
  }
}
