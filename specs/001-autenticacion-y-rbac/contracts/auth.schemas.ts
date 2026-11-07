/**
 * Contratos Zod de la feature `001-autenticacion-y-rbac`.
 *
 * Fuente ejecutable única: el backend valida con estos esquemas y el frontend deriva sus tipos
 * con `z.infer`. El OpenAPI 3.0 de `auth-api.openapi.yaml` se genera a partir de ellos.
 *
 * Reglas:
 * - Prohibido `any`. Se usa `unknown` cuando el tipo no se conoce y se valida antes de consumir.
 * - Los mensajes de error no revelan existencia de cuentas ni recursos.
 * - Las fechas viajan como ISO 8601 UTC.
 */

import { z } from 'zod';

/* -------------------------------------------------------------------------------------------------
 * Catálogos
 * ----------------------------------------------------------------------------------------------- */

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
]);

/* -------------------------------------------------------------------------------------------------
 * Primitivas reutilizables
 * ----------------------------------------------------------------------------------------------- */

export const DocumentNumberSchema = z
  .string()
  .regex(/^[A-Za-z0-9]{6,20}$/, 'El documento debe tener entre 6 y 20 caracteres alfanuméricos.');

export const PasswordSchema = z
  .string()
  .min(12, 'La contraseña debe tener al menos 12 caracteres.')
  .max(128, 'La contraseña no puede superar los 128 caracteres.')
  .refine((value) => value.trim().length > 0, 'La contraseña no puede ser solo espacios.');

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

/* -------------------------------------------------------------------------------------------------
 * Errores (RFC 7807)
 * ----------------------------------------------------------------------------------------------- */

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

/* -------------------------------------------------------------------------------------------------
 * Autenticación
 * ----------------------------------------------------------------------------------------------- */

export const LoginRequestSchema = z.object({
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
  password: PasswordSchema,
});

export const MeResponseSchema = z.object({
  id: UuidSchema,
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
  firstName: z.string().min(1).max(120),
  lastName: z.string().min(1).max(120),
  email: EmailSchema.nullable(),
  status: UserStatusSchema,
  roles: z.array(RoleCodeSchema).min(1),
  permissions: z.array(z.string().min(1)).min(1),
  lastLoginAt: UtcDateTimeSchema.nullable(),
});

export const LoginResponseSchema = z.object({
  user: MeResponseSchema,
  sessionId: UuidSchema,
  expiresAt: UtcDateTimeSchema,
});

export const CsrfResponseSchema = z.object({
  csrfToken: z.string().min(32).max(128),
  expiresAt: UtcDateTimeSchema,
});

export const ForgotPasswordRequestSchema = z.object({
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
});

export const ResetPasswordRequestSchema = z.object({
  token: z.string().min(32).max(256),
  newPassword: PasswordSchema,
});

export const ChangePasswordRequestSchema = z.object({
  currentPassword: PasswordSchema,
  newPassword: PasswordSchema,
});

/* -------------------------------------------------------------------------------------------------
 * Sesiones
 * ----------------------------------------------------------------------------------------------- */

export const SessionSummarySchema = z.object({
  id: UuidSchema,
  createdAt: UtcDateTimeSchema,
  lastSeenAt: UtcDateTimeSchema,
  absoluteExpiresAt: UtcDateTimeSchema,
  ipOrigin: IpOriginSchema,
  userAgent: z.string().max(400).nullable(),
  current: z.boolean(),
});

export const SessionListResponseSchema = z.object({
  items: z.array(SessionSummarySchema),
});

/* -------------------------------------------------------------------------------------------------
 * Usuarios (administración)
 * ----------------------------------------------------------------------------------------------- */

export const CreateUserRequestSchema = z.object({
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
  firstName: z.string().min(1).max(120),
  lastName: z.string().min(1).max(120),
  email: EmailSchema.nullable().optional(),
  phone: z.string().max(20).nullable().optional(),
  roles: z.array(RoleCodeSchema).min(1).superRefine((roles, ctx) => {
    if (new Set(roles).size !== roles.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Los roles no deben repetirse.' });
    }
  }),
});

export const UpdateUserRequestSchema = z
  .object({
    firstName: z.string().min(1).max(120).optional(),
    lastName: z.string().min(1).max(120).optional(),
    email: EmailSchema.nullable().optional(),
    phone: z.string().max(20).nullable().optional(),
    status: UserStatusSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debe indicar al menos un campo a actualizar.',
  });

export const AssignRolesRequestSchema = z.object({
  roles: z.array(RoleCodeSchema).min(1).superRefine((roles, ctx) => {
    if (new Set(roles).size !== roles.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Los roles no deben repetirse.' });
    }
  }),
});

export const UserSummarySchema = z.object({
  id: UuidSchema,
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
  firstName: z.string().min(1).max(120),
  lastName: z.string().min(1).max(120),
  email: EmailSchema.nullable(),
  phone: z.string().max(20).nullable(),
  status: UserStatusSchema,
  roles: z.array(RoleCodeSchema),
  lockedUntil: UtcDateTimeSchema.nullable(),
  lastLoginAt: UtcDateTimeSchema.nullable(),
  createdAt: UtcDateTimeSchema,
  updatedAt: UtcDateTimeSchema,
});

export const UserListQuerySchema = PaginationSchema.extend({
  status: UserStatusSchema.optional(),
  role: RoleCodeSchema.optional(),
  q: z.string().max(80).optional(),
});

export const UserListResponseSchema = PaginatedSchema(UserSummarySchema);

/* -------------------------------------------------------------------------------------------------
 * Representaciones
 * ----------------------------------------------------------------------------------------------- */

export const CreateRepresentationRequestSchema = z
  .object({
    patientId: UuidSchema,
    representativeDocumentType: DocumentTypeSchema,
    representativeDocumentNumber: DocumentNumberSchema,
    scopes: z.array(RepresentationScopeSchema).min(1),
    startsAt: UtcDateTimeSchema,
    endsAt: UtcDateTimeSchema,
    evidenceObjectKey: z.string().max(512).nullable().optional(),
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: 'La fecha de fin debe ser posterior a la de inicio.',
    path: ['endsAt'],
  })
  .refine((value) => new Set(value.scopes).size === value.scopes.length, {
    message: 'Los alcances no deben repetirse.',
    path: ['scopes'],
  });

export const ApproveRepresentationRequestSchema = z
  .object({
    startsAt: UtcDateTimeSchema,
    endsAt: UtcDateTimeSchema,
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: 'La fecha de fin debe ser posterior a la de inicio.',
    path: ['endsAt'],
  });

export const RejectRepresentationRequestSchema = z.object({
  reason: z.string().min(10).max(240),
});

export const RevokeRepresentationRequestSchema = z.object({
  reason: z.string().min(5).max(240),
});

export const RepresentationSummarySchema = z.object({
  id: UuidSchema,
  patientId: UuidSchema,
  representativeUserId: UuidSchema,
  status: RepresentationStatusSchema,
  scopes: z.array(RepresentationScopeSchema).min(1),
  startsAt: UtcDateTimeSchema.nullable(),
  endsAt: UtcDateTimeSchema.nullable(),
  grantedBy: UuidSchema.nullable(),
  revokedBy: UuidSchema.nullable(),
  revokedAt: UtcDateTimeSchema.nullable(),
  rejectionReason: z.string().max(240).nullable(),
  hasEvidence: z.boolean(),
  createdAt: UtcDateTimeSchema,
  updatedAt: UtcDateTimeSchema,
});

export const RepresentationListQuerySchema = PaginationSchema.extend({
  status: RepresentationStatusSchema.optional(),
  patientId: UuidSchema.optional(),
});

export const RepresentationListResponseSchema = PaginatedSchema(RepresentationSummarySchema);

export const EvidenceUploadUrlRequestSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
  sizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
});

export const EvidenceUploadUrlResponseSchema = z.object({
  uploadUrl: z.string().url(),
  objectKey: z.string().min(1),
  expiresAt: UtcDateTimeSchema,
  requiredHeaders: z.record(z.string(), z.string()),
});

export const EvidenceDownloadUrlResponseSchema = z.object({
  downloadUrl: z.string().url(),
  expiresAt: UtcDateTimeSchema,
});

/* -------------------------------------------------------------------------------------------------
 * Auditoría
 * ----------------------------------------------------------------------------------------------- */

export const AuditEventQuerySchema = PaginationSchema.extend({
  from: UtcDateTimeSchema.optional(),
  to: UtcDateTimeSchema.optional(),
  actorUserId: UuidSchema.optional(),
  eventType: AuditEventTypeSchema.optional(),
  resourceType: z.string().max(40).optional(),
  resourceId: z.string().max(64).optional(),
  result: AuditResultSchema.optional(),
}).refine(
  (value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to),
  { message: 'El rango de fechas es inválido.', path: ['to'] },
);

export const AuditEventSchema = z.object({
  id: UuidSchema,
  sequence: z.number().int().nonnegative(),
  eventType: AuditEventTypeSchema,
  actorUserId: UuidSchema.nullable(),
  actorRoles: z.array(RoleCodeSchema),
  action: z.string().min(1).max(80),
  resourceType: z.string().min(1).max(40),
  resourceId: z.string().max(64).nullable(),
  result: AuditResultSchema,
  ipOrigin: IpOriginSchema,
  userAgent: z.string().max(400).nullable(),
  occurredAt: UtcDateTimeSchema,
  metadata: z.record(z.string(), z.unknown()),
  prevHash: z.string().length(64).nullable(),
  hash: z.string().length(64),
});

export const AuditEventListResponseSchema = PaginatedSchema(AuditEventSchema);

export const CreateAuditScopeRequestSchema = z.object({
  auditorUserId: UuidSchema,
  scopeType: AuditScopeTypeSchema,
  scopeRef: z.string().min(1).max(64),
});

export const AuditScopeSchema = z.object({
  id: UuidSchema,
  auditorUserId: UuidSchema,
  scopeType: AuditScopeTypeSchema,
  scopeRef: z.string().min(1).max(64),
  grantedBy: UuidSchema.nullable(),
  grantedAt: UtcDateTimeSchema,
  revokedAt: UtcDateTimeSchema.nullable(),
});

export const AuditScopeListResponseSchema = z.object({
  items: z.array(AuditScopeSchema),
});

/* -------------------------------------------------------------------------------------------------
 * Operación
 * ----------------------------------------------------------------------------------------------- */

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  components: z.object({
    database: z.enum(['up', 'down']),
    redis: z.enum(['up', 'down']),
    storage: z.enum(['up', 'down']),
  }),
});

/* -------------------------------------------------------------------------------------------------
 * Tipos derivados (sin `any`)
 * ----------------------------------------------------------------------------------------------- */

export type DocumentType = z.infer<typeof DocumentTypeSchema>;
export type RoleCode = z.infer<typeof RoleCodeSchema>;
export type UserStatus = z.infer<typeof UserStatusSchema>;
export type RepresentationStatus = z.infer<typeof RepresentationStatusSchema>;
export type RepresentationScope = z.infer<typeof RepresentationScopeSchema>;
export type AuditScopeType = z.infer<typeof AuditScopeTypeSchema>;
export type AuditResult = z.infer<typeof AuditResultSchema>;
export type AuditEventType = z.infer<typeof AuditEventTypeSchema>;

export type ProblemDetails = z.infer<typeof ProblemDetailsSchema>;

export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
export type MeResponse = z.infer<typeof MeResponseSchema>;
export type CsrfResponse = z.infer<typeof CsrfResponseSchema>;
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export type SessionSummary = z.infer<typeof SessionSummarySchema>;
export type SessionListResponse = z.infer<typeof SessionListResponseSchema>;

export type CreateUserRequest = z.infer<typeof CreateUserRequestSchema>;
export type UpdateUserRequest = z.infer<typeof UpdateUserRequestSchema>;
export type AssignRolesRequest = z.infer<typeof AssignRolesRequestSchema>;
export type UserSummary = z.infer<typeof UserSummarySchema>;
export type UserListQuery = z.infer<typeof UserListQuerySchema>;
export type UserListResponse = z.infer<typeof UserListResponseSchema>;

export type CreateRepresentationRequest = z.infer<typeof CreateRepresentationRequestSchema>;
export type ApproveRepresentationRequest = z.infer<typeof ApproveRepresentationRequestSchema>;
export type RejectRepresentationRequest = z.infer<typeof RejectRepresentationRequestSchema>;
export type RevokeRepresentationRequest = z.infer<typeof RevokeRepresentationRequestSchema>;
export type RepresentationSummary = z.infer<typeof RepresentationSummarySchema>;
export type RepresentationListQuery = z.infer<typeof RepresentationListQuerySchema>;
export type RepresentationListResponse = z.infer<typeof RepresentationListResponseSchema>;

export type EvidenceUploadUrlRequest = z.infer<typeof EvidenceUploadUrlRequestSchema>;
export type EvidenceUploadUrlResponse = z.infer<typeof EvidenceUploadUrlResponseSchema>;
export type EvidenceDownloadUrlResponse = z.infer<typeof EvidenceDownloadUrlResponseSchema>;

export type AuditEventQuery = z.infer<typeof AuditEventQuerySchema>;
export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type AuditEventListResponse = z.infer<typeof AuditEventListResponseSchema>;
export type CreateAuditScopeRequest = z.infer<typeof CreateAuditScopeRequestSchema>;
export type AuditScope = z.infer<typeof AuditScopeSchema>;
export type AuditScopeListResponse = z.infer<typeof AuditScopeListResponseSchema>;

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
