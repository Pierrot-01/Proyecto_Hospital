export interface PasswordResetToken {
  id: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface PasswordResetRepository {
  create(input: {
    id: string;
    userId: string;
    tokenHash: string;
    requestedIp: string | null;
    expiresAt: Date;
    ahora: Date;
  }): Promise<void>;
  findActiveByHash(tokenHash: string): Promise<PasswordResetToken | null>;
  markUsed(id: string, ahora: Date): Promise<void>;
  invalidateActiveForUser(userId: string, ahora: Date): Promise<void>;
}
