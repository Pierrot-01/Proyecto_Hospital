import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import type { Env } from '../config/env.schema';

export const MINIO = Symbol('MINIO');

@Global()
@Module({
  providers: [
    {
      provide: MINIO,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): Client => {
        return new Client({
          endPoint: config.get('MINIO_ENDPOINT', { infer: true }),
          port: config.get('MINIO_PORT', { infer: true }),
          useSSL: config.get('MINIO_USE_SSL', { infer: true }),
          accessKey: config.get('MINIO_ACCESS_KEY', { infer: true }),
          secretKey: config.get('MINIO_SECRET_KEY', { infer: true }),
        });
      },
    },
  ],
  exports: [MINIO],
})
export class MinioModule implements OnApplicationShutdown {
  constructor(@Inject(MINIO) private readonly client: Client) {}

  onApplicationShutdown(): void {
    // El cliente MinIO no expone un cierre explícito de sockets persistentes.
    void this.client;
  }
}
