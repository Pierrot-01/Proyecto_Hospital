import { describe, expect, it } from 'vitest';
import { validarEnv } from '../../../src/shared/config/env.schema';

const BASE = {
  DATABASE_URL: 'postgresql://app:clave@localhost:5432/hhrh',
  REDIS_URL: 'redis://localhost:6379',
  MINIO_ENDPOINT: 'localhost',
  MINIO_ACCESS_KEY: 'minio',
  MINIO_SECRET_KEY: 'minio-secret',
  JWT_ISSUER: 'hhrh-api',
  JWT_AUDIENCE: 'hhrh-web',
  SMTP_FROM: 'no-reply@hospital.test',
  JWT_ACCESS_SECRET: 'jwt-secreto-propio-de-al-menos-32-caracteres',
  CSRF_SECRET: 'csrf-secreto-propio-de-al-menos-32-caracteres',
  CLINICAL_HMAC_SECRET: 'hmac-secreto-propio-de-al-menos-32-caracteres',
};

const PRODUCCION = {
  ...BASE,
  NODE_ENV: 'production',
  WEB_PUBLIC_ORIGIN: 'https://hospital.test',
  COOKIE_SECURE: 'true',
};

describe('validarEnv: secretos de desarrollo', () => {
  it('acepta los valores de desarrollo fuera de producción', () => {
    expect(() =>
      validarEnv({
        ...BASE,
        JWT_ACCESS_SECRET: 'dev-only-jwt-access-secret-change-me-32bytes',
        CLINICAL_HMAC_SECRET: undefined,
      }),
    ).not.toThrow();
  });

  it('acepta secretos propios en producción', () => {
    expect(() => validarEnv(PRODUCCION)).not.toThrow();
  });

  it('rechaza en producción el secreto clínico por defecto', () => {
    expect(() => validarEnv({ ...PRODUCCION, CLINICAL_HMAC_SECRET: undefined })).toThrow(
      /CLINICAL_HMAC_SECRET/,
    );
  });

  it('rechaza en producción secretos copiados de .env.example', () => {
    expect(() =>
      validarEnv({
        ...PRODUCCION,
        JWT_ACCESS_SECRET: 'dev-only-jwt-access-secret-change-me-32bytes',
        CSRF_SECRET: 'dev-only-csrf-secret-change-me-32bytes',
      }),
    ).toThrow(/JWT_ACCESS_SECRET, CSRF_SECRET/);
  });
});
