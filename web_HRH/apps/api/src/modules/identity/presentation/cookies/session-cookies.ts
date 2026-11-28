import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Env } from '../../../../shared/config/env.schema';
import type { ConfigService } from '@nestjs/config';

export interface TokensCookies {
  accessToken: string;
  refreshToken: string;
}

export interface OpcionesCookies {
  secure: boolean;
  domain: string;
  apiPrefix: string;
  accessTtl: number;
  refreshTtl: number;
}

export function opcionesCookiesDesdeConfig(config: ConfigService<Env, true>): OpcionesCookies {
  return {
    secure: config.get('COOKIE_SECURE', { infer: true }),
    domain: config.get('COOKIE_DOMAIN', { infer: true }),
    apiPrefix: config.get('API_PREFIX', { infer: true }),
    accessTtl: config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
    refreshTtl: config.get('JWT_REFRESH_TTL_SECONDS', { infer: true }),
  };
}

function dominioNormalizado(domain: string | undefined): string | undefined {
  if (!domain || domain === 'localhost' || domain === '127.0.0.1') {
    return undefined;
  }
  return domain;
}

export function establecerCookiesSesion(
  reply: FastifyReply,
  tokens: TokensCookies,
  opciones: OpcionesCookies,
): void {
  const domain = dominioNormalizado(opciones.domain);
  reply.setCookie('hr_session', tokens.accessToken, {
    httpOnly: true,
    sameSite: 'strict',
    secure: opciones.secure,
    path: '/',
    ...(domain ? { domain } : {}),
    maxAge: opciones.accessTtl,
  });
  reply.setCookie('hr_refresh', tokens.refreshToken, {
    httpOnly: true,
    sameSite: 'strict',
    secure: opciones.secure,
    path: `${opciones.apiPrefix}/auth`,
    ...(domain ? { domain } : {}),
    maxAge: opciones.refreshTtl,
  });
}

export function limpiarCookiesSesion(reply: FastifyReply, opciones: OpcionesCookies): void {
  const domain = dominioNormalizado(opciones.domain);
  reply.clearCookie('hr_session', {
    httpOnly: true,
    sameSite: 'strict',
    secure: opciones.secure,
    path: '/',
    ...(domain ? { domain } : {}),
  });
  reply.clearCookie('hr_refresh', {
    httpOnly: true,
    sameSite: 'strict',
    secure: opciones.secure,
    path: `${opciones.apiPrefix}/auth`,
    ...(domain ? { domain } : {}),
  });
}

export function leerRefreshToken(request: FastifyRequest): string | undefined {
  const cookies = (request as FastifyRequest & { cookies?: Record<string, string | undefined> })
    .cookies;
  return cookies?.['hr_refresh'];
}
