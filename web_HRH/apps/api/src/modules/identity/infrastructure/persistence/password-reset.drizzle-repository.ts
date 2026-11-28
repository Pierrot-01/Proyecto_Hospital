import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type {
  PasswordResetRepository,
  PasswordResetToken,
} from '../../application/ports/password-reset.repository';
import { passwordResetTokens } from './schema';

@Injectable()
export class PasswordResetDrizzleRepository implements PasswordResetRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async create(input: {
    id: string;
    userId: string;
    tokenHash: string;
    requestedIp: string | null;
    expiresAt: Date;
    ahora: Date;
  }): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: input.ahora })
        .where(
          and(eq(passwordResetTokens.userId, input.userId), isNull(passwordResetTokens.usedAt)),
        );
      await tx.insert(passwordResetTokens).values({
        id: input.id,
        userId: input.userId,
        tokenHash: input.tokenHash,
        requestedIp: input.requestedIp,
        expiresAt: input.expiresAt,
        createdAt: input.ahora,
      });
    });
  }

  async findActiveByHash(tokenHash: string): Promise<PasswordResetToken | null> {
    const [fila] = await this.db
      .select()
      .from(passwordResetTokens)
      .where(
        and(eq(passwordResetTokens.tokenHash, tokenHash), isNull(passwordResetTokens.usedAt)),
      )
      .limit(1);
    if (!fila) return null;
    return {
      id: fila.id,
      userId: fila.userId,
      expiresAt: fila.expiresAt,
      usedAt: fila.usedAt,
      createdAt: fila.createdAt,
    };
  }

  async markUsed(id: string, ahora: Date): Promise<void> {
    await this.db
      .update(passwordResetTokens)
      .set({ usedAt: ahora })
      .where(and(eq(passwordResetTokens.id, id), isNull(passwordResetTokens.usedAt)));
  }

  async invalidateActiveForUser(userId: string, ahora: Date): Promise<void> {
    await this.db
      .update(passwordResetTokens)
      .set({ usedAt: ahora })
      .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));
  }
}
