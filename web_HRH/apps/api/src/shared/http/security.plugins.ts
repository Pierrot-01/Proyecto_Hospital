import cookie from '@fastify/cookie';
import csrf from '@fastify/csrf-protection';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { HttpStatus } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type Redis from 'ioredis';
import { AppException, ERRORES } from './app.exception';

export interface OpcionesSeguridad {
  csrfSecret: string;
  cookieDomain: string;
  cookieSecure: boolean;
  redis?: Redis;
  produccion: boolean;
  /** Origen del almacenamiento de objetos que sirve las URLs firmadas (PDF e imágenes). */
  storageOrigin?: string;
  rateLimitMax?: number;
  rateLimitTimeWindow?: string | number;
}

export async function registrarPluginsSeguridad(
  app: NestFastifyApplication,
  opciones: OpcionesSeguridad,
): Promise<void> {
  const origenAlmacenamiento = opciones.storageOrigin ? [opciones.storageOrigin] : [];

  await app.register(helmet, {
    hsts: {
      maxAge: 31_536_000,
      includeSubDomains: true,
      preload: true,
    },
    contentSecurityPolicy: opciones.produccion
      ? {
          directives: {
            defaultSrc: ["'self'"],
            baseUri: ["'self'"],
            frameAncestors: ["'none'"],
            objectSrc: ["'none'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com'],
            imgSrc: ["'self'", 'data:', 'blob:', ...origenAlmacenamiento],
            connectSrc: ["'self'", ...origenAlmacenamiento],
            frameSrc: ["'self'", ...origenAlmacenamiento],
          },
        }
      : false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' },
  });

  await app.register(cookie, {
    secret: opciones.csrfSecret,
    hook: 'onRequest',
  });

  await app.register(multipart, {
    throwFileSizeLimit: false,
    limits: {
      fieldNameSize: 100,
      fieldSize: 65_536,
      fields: 20,
      fileSize: 10 * 1024 * 1024, // 10 MiB tope por archivo individual (PDF <= 10 MB; imágenes <= 5 MB se validan en vuelo)
      files: 10,
    },
  });

  await app.register(csrf, {
    cookieOpts: {
      path: '/',
      sameSite: 'strict',
      secure: opciones.cookieSecure,
      httpOnly: true,
      domain: opciones.cookieDomain,
    },
  });

  await app.register(rateLimit, {
    global: true,
    max: opciones.rateLimitMax ?? 300,
    timeWindow: opciones.rateLimitTimeWindow ?? '1 minute',
    ...(opciones.redis ? { redis: opciones.redis } : {}),
    nameSpace: 'hhrh:rl:',
    continueExceeding: false,
    skipOnError: true,
    addHeadersOnExceeding: {
      'x-ratelimit-limit': true,
      'x-ratelimit-remaining': true,
      'x-ratelimit-reset': true,
    },
    addHeaders: {
      'x-ratelimit-limit': true,
      'x-ratelimit-remaining': true,
      'x-ratelimit-reset': true,
      'retry-after': true,
    },
    errorResponseBuilder: () => {
      const err = new AppException(
        ERRORES.RATE_LIMITED,
        HttpStatus.TOO_MANY_REQUESTS,
        'Demasiadas solicitudes. Intente nuevamente más tarde.',
      );
      return Object.assign(err, { statusCode: HttpStatus.TOO_MANY_REQUESTS });
    },
  });
}
