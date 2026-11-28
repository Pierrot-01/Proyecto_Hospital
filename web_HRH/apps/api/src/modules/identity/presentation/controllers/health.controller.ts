import { Controller, Get, Inject, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FastifyReply } from 'fastify';
import type { Client } from 'minio';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import type { HealthResponse } from '@hhrh/contracts';
import type { Env } from '../../../../shared/config/env.schema';
import { PG_POOL } from '../../../../shared/database/database.module';
import { REDIS } from '../../../../shared/redis/redis.module';
import { MINIO } from '../../../../shared/storage/minio.module';
import { Public } from '../decorators/public.decorator';

@Controller()
export class HealthController {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(MINIO) private readonly minio: Client,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get('health')
  @Public()
  async health(@Res() reply: FastifyReply): Promise<void> {
    const [db, redis, storage] = await Promise.all([
      this.pool
        .query('SELECT 1')
        .then(() => 'up' as const)
        .catch(() => 'down' as const),
      this.redis
        .ping()
        .then(() => 'up' as const)
        .catch(() => 'down' as const),
      this.minio
        .bucketExists(this.config.get('MINIO_BUCKET_EVIDENCE', { infer: true }))
        .then((existe) => (existe ? ('up' as const) : ('down' as const)))
        .catch(() => 'down' as const),
    ]);

    const status: HealthResponse['status'] =
      db === 'up' && redis === 'up' && storage === 'up'
        ? 'ok'
        : db === 'up'
          ? 'degraded'
          : 'down';

    const body: HealthResponse = {
      status,
      components: { database: db, redis, storage },
    };
    await reply.status(status === 'ok' ? 200 : 503).send(body);
  }
}
