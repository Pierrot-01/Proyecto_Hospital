import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';
import type Redis from 'ioredis';
import { AppModule } from './app.module';
import type { Env } from './shared/config/env.schema';
import { registrarPluginsSeguridad } from './shared/http/security.plugins';
import { REDIS } from './shared/redis/redis.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      trustProxy: true,
      bodyLimit: 1_048_576,
      disableRequestLogging: false,
    }),
    { bufferLogs: true },
  );

  app.useLogger(app.get(Logger));

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const prefijo = config.get('API_PREFIX', { infer: true });
  app.setGlobalPrefix(prefijo.replace(/^\//, ''));

  await registrarPluginsSeguridad(app, {
    csrfSecret: config.get('CSRF_SECRET', { infer: true }),
    cookieDomain: config.get('COOKIE_DOMAIN', { infer: true }),
    cookieSecure: config.get('COOKIE_SECURE', { infer: true }),
    redis: app.get<Redis>(REDIS),
    produccion: config.get('NODE_ENV', { infer: true }) === 'production',
    rateLimitMax: config.get('RATE_LIMIT_MAX', { infer: true }),
  });

  app.enableShutdownHooks();

  const puerto = config.get('PORT', { infer: true });
  await app.listen({ port: puerto, host: '0.0.0.0' });
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(
    `No se pudo iniciar la API: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
