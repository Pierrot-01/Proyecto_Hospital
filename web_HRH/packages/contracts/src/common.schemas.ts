import { z } from 'zod';

export const DocumentTypeSchema = z.enum(['DNI', 'CE', 'PASAPORTE']);

export const RoleCodeSchema = z.enum([
  'PACIENTE',
  'REPRESENTANTE',
  'AGENTE_ADMISION',
  'LABORATORIO',
  'IMAGENES',
  'VALIDADOR',
  'MEDICO',
  'ADMINISTRADOR',
  'AUDITOR',
]);

export const UserStatusSchema = z.enum(['ACTIVO', 'INACTIVO', 'BLOQUEADO']);

export const RepresentationStatusSchema = z.enum([
  'PENDIENTE',
  'ACTIVA',
  'RECHAZADA',
  'REVOCADA',
  'VENCIDA',
]);

export const RepresentationScopeSchema = z.enum(['CITAS', 'RESULTADOS', 'DATOS_PERSONALES']);

export const AuditScopeTypeSchema = z.enum(['MODULE', 'PATIENT']);

export const AuditResultSchema = z.enum(['SUCCESS', 'DENIED', 'ERROR']);

export const AuditEventTypeSchema = z.enum([
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'LOGIN_BLOCKED',
  'LOGOUT',
  'SESSION_EXPIRED',
  'SESSION_REVOKED',
  'SESSION_REUSE_DETECTED',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'PASSWORD_CHANGED',
  'ACCESS_DENIED',
  'CLINICAL_DATA_ACCESS',
  'ACCOUNT_CREATED',
  'ACCOUNT_STATUS_CHANGED',
  'ROLE_ASSIGNED',
  'ROLE_REVOKED',
  'REPRESENTATION_REQUESTED',
  'REPRESENTATION_APPROVED',
  'REPRESENTATION_REJECTED',
  'REPRESENTATION_REVOKED',
  'REPRESENTATION_EXPIRED',
  'EVIDENCE_ACCESS',
  'AUDIT_QUERY',
  'AUDIT_SCOPE_GRANTED',
  'AUDIT_SCOPE_REVOKED',
  'REPORT_STATUS_CHANGED',
  'PATIENT_REGISTERED',
  'IDENTITY_VERIFICATION_REQUESTED',
  'IDENTITY_VERIFICATION_APPROVED',
  'IDENTITY_VERIFICATION_REJECTED',
]);

export const DocumentNumberSchema = z
  .string()
  .regex(/^[A-Za-z0-9]{6,20}$/, 'El documento debe tener entre 6 y 20 caracteres alfanuméricos.');

export const PasswordSchema = z
  .string()
  .min(12, 'La contraseña debe tener al menos 12 caracteres.')
  .max(128, 'La contraseña no puede superar los 128 caracteres.')
  .refine((value) => value.trim().length > 0, 'La contraseña no puede ser solo espacios.');

/**
 * Requisitos de una contraseña NUEVA (cambio o creación). El inicio de sesión sigue usando
 * PasswordSchema para no bloquear contraseñas creadas antes de esta política.
 */
export const REQUISITOS_CONTRASENA = [
  { id: 'longitud', texto: 'Entre 12 y 128 caracteres', cumple: (v: string) => v.length >= 12 && v.length <= 128 },
  { id: 'mayuscula', texto: 'Al menos una letra mayúscula (A-Z)', cumple: (v: string) => /[A-ZÁÉÍÓÚÑ]/.test(v) },
  { id: 'minuscula', texto: 'Al menos una letra minúscula (a-z)', cumple: (v: string) => /[a-záéíóúñ]/.test(v) },
  { id: 'numero', texto: 'Al menos un número (0-9)', cumple: (v: string) => /\d/.test(v) },
  { id: 'simbolo', texto: 'Al menos un símbolo (por ejemplo ! # $ % & * ?)', cumple: (v: string) => /[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9\s]/.test(v) },
  { id: 'espacios', texto: 'Sin espacios al inicio ni al final', cumple: (v: string) => v.length > 0 && v === v.trim() },
] as const;

export const NewPasswordSchema = z.string().superRefine((valor, ctx) => {
  const falta = REQUISITOS_CONTRASENA.find((r) => !r.cumple(valor));
  if (falta) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `La contraseña no cumple: ${falta.texto.toLowerCase()}.` });
  }
});

export const EmailSchema = z.string().email('Correo electrónico inválido.').max(254);

export const UuidSchema = z.string().uuid();

export const UtcDateTimeSchema = z
  .string()
  .datetime({ offset: true, message: 'Se espera una fecha ISO 8601 con zona horaria.' });

export const IpOriginSchema = z.string().min(3).max(45);

export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const PaginatedSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().min(0),
  });

export const ProblemFieldErrorSchema = z.object({
  field: z.string().min(1),
  message: z.string().min(1),
});

export const ProblemDetailsSchema = z.object({
  type: z.string().url(),
  title: z.string().min(1),
  status: z.number().int().min(400).max(599),
  code: z.string().min(1),
  detail: z.string().optional(),
  instance: z.string().optional(),
  requestId: UuidSchema.optional(),
  errors: z.array(ProblemFieldErrorSchema).optional(),
});

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  components: z.object({
    database: z.enum(['up', 'down']),
    redis: z.enum(['up', 'down']),
    storage: z.enum(['up', 'down']),
  }),
});

export type DocumentType = z.infer<typeof DocumentTypeSchema>;
export type RoleCode = z.infer<typeof RoleCodeSchema>;
export type UserStatus = z.infer<typeof UserStatusSchema>;
export type RepresentationStatus = z.infer<typeof RepresentationStatusSchema>;
export type RepresentationScope = z.infer<typeof RepresentationScopeSchema>;
export type AuditScopeType = z.infer<typeof AuditScopeTypeSchema>;
export type AuditResult = z.infer<typeof AuditResultSchema>;
export type AuditEventType = z.infer<typeof AuditEventTypeSchema>;
export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
