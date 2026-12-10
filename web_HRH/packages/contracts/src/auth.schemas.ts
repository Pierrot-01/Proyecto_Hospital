import { z } from 'zod';
import {
  DocumentNumberSchema,
  DocumentTypeSchema,
  EmailSchema,
  NewPasswordSchema,
  PasswordSchema,
  RoleCodeSchema,
  UserStatusSchema,
  UtcDateTimeSchema,
  UuidSchema,
} from './common.schemas';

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
  /** Spec 008: N1 = solo citas; N2 = identidad verificada (también resultados). */
  accessLevel: z.enum(['N1', 'N2']).optional(),
  /** Spec 008: la cuenta usa una clave temporal y debe cambiarla antes de continuar. */
  mustChangePassword: z.boolean().optional(),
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
  newPassword: NewPasswordSchema,
});

export const ChangePasswordRequestSchema = z.object({
  currentPassword: PasswordSchema,
  newPassword: NewPasswordSchema,
});

export const SessionSummarySchema = z.object({
  id: UuidSchema,
  createdAt: UtcDateTimeSchema,
  lastSeenAt: UtcDateTimeSchema,
  absoluteExpiresAt: UtcDateTimeSchema,
  ipOrigin: z.string().min(3).max(45),
  userAgent: z.string().max(400).nullable(),
  current: z.boolean(),
});

export const SessionListResponseSchema = z.object({
  items: z.array(SessionSummarySchema),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
export type MeResponse = z.infer<typeof MeResponseSchema>;
export type CsrfResponse = z.infer<typeof CsrfResponseSchema>;
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;
export type SessionSummary = z.infer<typeof SessionSummarySchema>;
export type SessionListResponse = z.infer<typeof SessionListResponseSchema>;
