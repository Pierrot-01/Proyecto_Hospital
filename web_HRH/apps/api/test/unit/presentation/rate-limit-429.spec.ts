import { Controller, Get } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ProblemDetailsFilter } from '../../../src/shared/http/problem-details.filter';
import { registrarPluginsSeguridad } from '../../../src/shared/http/security.plugins';

@Controller('rl-test')
class RateLimitTestController {
  @Get('ping')
  ping(): { ok: boolean } {
    return { ok: true };
  }

  @Get('boom')
  boom(): never {
    throw new Error('Fallo interno inesperado de prueba');
  }
}

describe('Regresión D-01: integración de @fastify/rate-limit con ProblemDetailsFilter', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [RateLimitTestController],
    }).compile();

    app = mod.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.useGlobalFilters(new ProblemDetailsFilter());
    await registrarPluginsSeguridad(app, {
      csrfSecret: 'test-csrf-secret-at-least-32-characters-long',
      cookieDomain: 'localhost',
      cookieSecure: false,
      produccion: false,
      rateLimitMax: 3,
      rateLimitTimeWindow: 1000,
    });
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('devuelve HTTP 429 RFC 7807 con cabeceras de límite al exceder la cuota y se recupera tras la ventana', async () => {
    const fastify = app.getHttpAdapter().getInstance();

    // 3 solicitudes dentro del límite -> 200 OK
    for (let i = 1; i <= 3; i++) {
      const res = await fastify.inject({ method: 'GET', url: '/rl-test/ping' });
      expect(res.statusCode).toBe(200);
      expect(res.headers['x-ratelimit-limit']).toBe('3');
      expect(res.headers['x-ratelimit-remaining']).toBe(String(3 - i));
    }

    // 4ta solicitud excede el límite -> 429 (no 500) con RFC 7807 y cabeceras
    const blocked = await fastify.inject({ method: 'GET', url: '/rl-test/ping' });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['content-type']).toContain('application/problem+json');
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.headers['x-ratelimit-limit']).toBe('3');
    expect(blocked.headers['x-ratelimit-remaining']).toBe('0');

    const body = blocked.json<{ status: number; code: string; title: string; type: string; detail: string }>();
    expect(body.status).toBe(429);
    expect(body.code).toBe('RATE_LIMITED');
    expect(body.title).toBe('TOO_MANY_REQUESTS');
    expect(body.type).toContain('rate-limited');

    // Esperar a que venza la ventana de 1000 ms -> debe recuperarse con 200 OK
    await new Promise((r) => setTimeout(r, 1150));
    const recovered = await fastify.inject({ method: 'GET', url: '/rl-test/ping' });
    expect(recovered.statusCode).toBe(200);
    expect(recovered.json()).toEqual({ ok: true });
  });

  it('no convierte errores internos inesperados en HTTP 429', async () => {
    await new Promise((r) => setTimeout(r, 1150));
    const fastify = app.getHttpAdapter().getInstance();
    const res = await fastify.inject({ method: 'GET', url: '/rl-test/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.headers['content-type']).toContain('application/problem+json');
    const body = res.json<{ status: number; code: string }>();
    expect(body.status).toBe(500);
    expect(body.code).toBe('INTERNAL_ERROR');
  });
});
