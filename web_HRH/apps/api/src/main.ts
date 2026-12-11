import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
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
    storageOrigin: config.get('STORAGE_PUBLIC_ORIGIN', { infer: true }),
    rateLimitMax: config.get('RATE_LIMIT_MAX', { infer: true }),
  });

  await servirWeb(app, config.get('WEB_DIST_DIR', { infer: true }), prefijo);

  app.enableShutdownHooks();

  const puerto = config.get('PORT', { infer: true });
  await app.listen({ port: puerto, host: '0.0.0.0' });
}

/**
 * En el despliegue, el API sirve también la web compilada: una sola URL y un mismo origen,
 * así las cookies de sesión (SameSite=Strict) y el CSRF funcionan sin CORS.
 */
async function servirWeb(
  app: NestFastifyApplication,
  directorio: string | undefined,
  prefijoApi: string,
): Promise<void> {
  if (!directorio) return;
  const raiz = resolve(directorio);
  if (!existsSync(join(raiz, 'index.html'))) {
    throw new Error(`WEB_DIST_DIR no contiene index.html: ${raiz}`);
  }

  await app.register(fastifyStatic, {
    root: raiz,
    wildcard: false,
    index: false,
    // Entrega las versiones .br/.gz generadas en el build según Accept-Encoding del navegador.
    preCompressed: true,
    // Los archivos de /assets/ llevan un hash en el nombre (Vite): si cambian, cambia el nombre.
    // Por eso el navegador y la CDN pueden guardarlos un año sin volver a pedirlos.
    setHeaders: (res, ruta) => {
      if (/[\\/]assets[\\/]/.test(ruta)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  });

  // Rutas de la SPA (/, /login, /app/...): devuelven index.html; las rutas del API, 404 JSON.
  app
    .getHttpAdapter()
    .getInstance()
    .get('/*', (request, reply) => {
      if (request.url.startsWith(prefijoApi)) {
        return reply.code(404).send({ status: 404, code: 'NOT_FOUND', detail: 'Recurso no encontrado.' });
      }
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    });
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(
    `No se pudo iniciar la API: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
