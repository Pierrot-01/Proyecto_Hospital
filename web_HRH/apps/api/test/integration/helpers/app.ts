import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { cargarEnv } from '../../../src/shared/config/load-env';
import { validarAislamientoBaseDatos } from './db';
import { validarAislamientoRedis } from './redis';

export const integracionActiva = process.env.INTEGRATION_TESTS === '1';

export const PREFIJO = (process.env.API_PREFIX ?? '/api/v1').replace(/\/+$/, '');

export async function crearAppDePrueba(): Promise<NestFastifyApplication> {
  cargarEnv();
  process.env.NODE_ENV = 'test';

  validarAislamientoBaseDatos(process.env.DATABASE_ADMIN_URL, process.env.DATABASE_URL);
  validarAislamientoRedis(process.env.REDIS_URL);

  const { AppModule } = await import('../../../src/app.module');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({
      trustProxy: true,
      bodyLimit: 1_048_576,
    }),
  );

  app.setGlobalPrefix(PREFIJO.replace(/^\/+/, ''));
  await app.register(cookie, {
    secret: process.env.CSRF_SECRET ?? 'integration-secret-with-at-least-32-chars',
  });
  await app.register(multipart, {
    throwFileSizeLimit: false,
    limits: {
      fieldNameSize: 100,
      fieldSize: 65_536,
      fields: 20,
      fileSize: 10 * 1024 * 1024,
      files: 10,
    },
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

export async function obtenerCsrf(agent: ReturnType<typeof request.agent>): Promise<string> {
  const respuesta = await agent.get(`${PREFIJO}/auth/csrf`).expect(200);
  return String((respuesta.body as { csrfToken: string }).csrfToken);
}

export function cookieDe(respuesta: request.Response, nombre: string): string {
  const encabezados = respuesta.headers['set-cookie'];
  const lineas = Array.isArray(encabezados)
    ? encabezados
    : typeof encabezados === 'string'
      ? [encabezados]
      : [];
  const linea = lineas.find((valor) => valor.startsWith(`${nombre}=`));
  if (linea === undefined) {
    throw new Error(`No se recibió la cookie ${nombre}.`);
  }
  return linea.slice(nombre.length + 1).split(';')[0] ?? '';
}
