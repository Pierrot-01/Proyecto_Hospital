import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type Redis from 'ioredis';
import { REDIS } from '../../../../shared/redis/redis.module';
import type { DistributedLockPort, LockHandle } from '../../application/ports/distributed-lock.port';

const RELEASE_LUA_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

@Injectable()
export class RedisDistributedLockAdapter implements DistributedLockPort {
  private readonly logger = new Logger(RedisDistributedLockAdapter.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async acquire(key: string, ttlMs = 5000): Promise<LockHandle | null> {
    const token = randomUUID();

    try {
      // SET key token PX ttlMs NX: solo asigna si no existe, con expiración en ms
      const result = await this.redis.set(key, token, 'PX', ttlMs, 'NX');

      if (result !== 'OK') {
        this.logger.debug(`Colisión de concurrencia al intentar adquirir candado: ${key}`);
        return null;
      }

      return {
        key,
        token,
        release: async () => {
          try {
            await this.redis.eval(RELEASE_LUA_SCRIPT, 1, key, token);
          } catch (err) {
            this.logger.error(`Error al liberar candado ${key}: ${(err as Error).message}`);
          }
        },
      };
    } catch (err) {
      this.logger.error(`Error de Redis al intentar adquirir candado ${key}: ${(err as Error).message}`);
      return null;
    }
  }
}
