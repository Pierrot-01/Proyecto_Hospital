import { z } from 'zod';

const BooleanFromString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  API_PREFIX: z.string().startsWith('/').default('/api/v1'),
  WEB_PUBLIC_ORIGIN: z.string().url().refine((value) => {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
      url.pathname === '/' && !url.search && !url.hash;
  }, 'Debe ser un origen HTTP(S) sin ruta, credenciales ni parámetros.').default('http://localhost:5173'),

  DATABASE_URL: z.string().url(),
  DATABASE_ADMIN_URL: z.string().url().optional(),

  REDIS_URL: z.string().url(),

  MINIO_ENDPOINT: z.string().min(1),
  MINIO_PORT: z.coerce.number().int().min(1).max(65535).default(9000),
  MINIO_USE_SSL: BooleanFromString.default('false'),
  MINIO_ACCESS_KEY: z.string().min(3),
  MINIO_SECRET_KEY: z.string().min(8),
  MINIO_BUCKET_EVIDENCE: z.string().min(3).default('hhrh-evidence'),
  MINIO_BUCKET_DIAGNOSTICS: z.string().min(3).default('hospital-diagnostics'),
  MINIO_PRESIGN_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(900),

  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(28800),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_PRIVATE_KEY: z.string().min(32).optional(),
  JWT_PUBLIC_KEY: z.string().min(32).optional(),

  SESSION_IDLE_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  SESSION_ABSOLUTE_TTL_SECONDS: z.coerce.number().int().positive().default(28800),

  COOKIE_DOMAIN: z.string().min(1).default('localhost'),
  /** Carpeta con la web compilada (Vite). Si se define, el API también sirve la SPA. */
  WEB_DIST_DIR: z.string().min(1).optional(),
  /** Origen público del almacenamiento (URLs firmadas); se agrega a la CSP en producción. */
  STORAGE_PUBLIC_ORIGIN: z.string().url().optional(),
  COOKIE_SECURE: BooleanFromString.default('false'),
  CSRF_SECRET: z.string().min(32),
  CLINICAL_HMAC_SECRET: z
    .string()
    .min(32)
    .default('dev-only-clinical-hmac-secret-change-me-32bytes'),

  MAX_FAILED_ATTEMPTS: z.coerce.number().int().positive().default(5),
  FAILED_ATTEMPTS_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  LOCK_DURATION_MINUTES: z.coerce.number().int().positive().default(15),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().max(30).default(30),

  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_FROM: z.string().email(),
  /** Si está definida, los correos salen por la API HTTPS de Resend en vez de SMTP. */
  RESEND_API_KEY: z.string().min(1).optional(),
  /** Si está definida, tiene prioridad: los correos salen por la API HTTPS de Brevo. */
  BREVO_API_KEY: z.string().min(1).optional(),
  /** Asistente RAG: si está definida, un modelo de Groq redacta la respuesta solo con las fuentes. */
  GROQ_API_KEY: z.string().min(1).optional(),
  GROQ_MODEL: z.string().min(1).default('llama-3.1-8b-instant'),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
});

export type Env = z.infer<typeof EnvSchema>;

export function validarEnv(config: Record<string, unknown>): Env {
  const resultado = EnvSchema.safeParse(config);
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuración de entorno inválida: ${detalle}`);
  }

  const env = resultado.data;
  if (env.NODE_ENV === 'production' && new URL(env.WEB_PUBLIC_ORIGIN).protocol !== 'https:') {
    throw new Error('Configuración de entorno inválida: WEB_PUBLIC_ORIGIN requiere HTTPS en producción.');
  }
  const usaClaveSimetrica = env.JWT_ACCESS_SECRET !== undefined;
  const usaClaveAsimetrica = env.JWT_PRIVATE_KEY !== undefined && env.JWT_PUBLIC_KEY !== undefined;
  if (!usaClaveSimetrica && !usaClaveAsimetrica) {
    throw new Error(
      'Configuración de entorno inválida: defina JWT_ACCESS_SECRET o el par JWT_PRIVATE_KEY/JWT_PUBLIC_KEY.',
    );
  }
  if (env.SESSION_IDLE_TTL_SECONDS > env.SESSION_ABSOLUTE_TTL_SECONDS) {
    throw new Error(
      'Configuración de entorno inválida: SESSION_IDLE_TTL_SECONDS no puede superar SESSION_ABSOLUTE_TTL_SECONDS.',
    );
  }
  if (env.JWT_ACCESS_TTL_SECONDS > env.SESSION_IDLE_TTL_SECONDS) {
    throw new Error(
      'Configuración de entorno inválida: JWT_ACCESS_TTL_SECONDS no puede superar SESSION_IDLE_TTL_SECONDS.',
    );
  }
  if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
    throw new Error('Configuración de entorno inválida: COOKIE_SECURE debe ser true en producción.');
  }
  if (env.NODE_ENV === 'production') {
    const secretosDeDesarrollo = (
      [
        ['JWT_ACCESS_SECRET', env.JWT_ACCESS_SECRET],
        ['CSRF_SECRET', env.CSRF_SECRET],
        ['CLINICAL_HMAC_SECRET', env.CLINICAL_HMAC_SECRET],
      ] as const
    )
      .filter(([, valor]) => valor !== undefined && /dev-only|change-me/i.test(valor))
      .map(([nombre]) => nombre);
    if (secretosDeDesarrollo.length > 0) {
      throw new Error(
        `Configuración de entorno inválida: ${secretosDeDesarrollo.join(', ')} conserva el valor de desarrollo; defina un secreto propio en producción.`,
      );
    }
  }
  if (env.NODE_ENV === 'production' && env.RATE_LIMIT_MAX > 300) {
    throw new Error('Configuración de entorno inválida: RATE_LIMIT_MAX no puede superar 300 en producción.');
  }

  return env;
}
