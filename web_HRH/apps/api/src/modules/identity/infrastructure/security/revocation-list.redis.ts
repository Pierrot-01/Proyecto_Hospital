import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type { Env } from '../../../../shared/config/env.schema';
import { REDIS } from '../../../../shared/redis/redis.module';
import type { RevocationList } from '../../application/ports/revocation-list.port';

@Injectable()
export class RedisRevocationList implements RevocationList {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get ttl(): number {
    return this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true });
  }

  async revokeSession(sessionId: string, ttlSeconds: number): Promise<void> {
    await this.redis.set(`hhrh:revoked:session:${sessionId}`, '1', 'EX', ttlSeconds);
  }

  async revokeRepresentation(representacionId: string, ttlSeconds: number): Promise<void> {
    await this.redis.set(`hhrh:revoked:representation:${representacionId}`, '1', 'EX', ttlSeconds);
  }

  async isSessionRevoked(sessionId: string): Promise<boolean> {
    return (await this.redis.exists(`hhrh:revoked:session:${sessionId}`)) === 1;
  }

  async isRepresentationRevoked(representacionId: string): Promise<boolean> {
    return (await this.redis.exists(`hhrh:revoked:representation:${representacionId}`)) === 1;
  }

  get ttlSesion(): number {
    return this.ttl;
  }
}
