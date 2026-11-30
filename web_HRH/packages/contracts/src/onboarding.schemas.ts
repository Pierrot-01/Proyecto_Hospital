import { z } from 'zod';
import {
  DocumentNumberSchema,
  DocumentTypeSchema,
  EmailSchema,
  UtcDateTimeSchema,
  UuidSchema,
} from './common.schemas';

/**
 * Spec 008 · Registro de pacientes y verificación de identidad por niveles.
 * N1 = cuenta básica (solo citas). N2 = identidad verificada (citas y resultados).
 */
export const AccessLevelSchema = z.enum(['N1', 'N2']);

const FechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use el formato AAAA-MM-DD.')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Fecha inválida.');

const NombreSchema = z.string().trim().min(1, 'Campo obligatorio.').max(120);
const TelefonoSchema = z
  .string()
  .trim()
  .regex(/^\+?\d{6,15}$/, 'Teléfono inválido.')
  .max(20);

/** Registro asistido en ventanilla por el agente de admisión. */
export const RegisterPatientAtDeskRequestSchema = z.object({
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
  firstName: NombreSchema,
  lastName: NombreSchema,
  birthDate: FechaSchema,
  email: EmailSchema.nullable().optional(),
  phone: TelefonoSchema.nullable().optional(),
});

export const RegisterPatientAtDeskResponseSchema = z.object({
  userId: UuidSchema,
  patientId: UuidSchema,
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
  fullName: z.string(),
  accessLevel: AccessLevelSchema,
  /** Se muestra una sola vez para imprimirla en la Boleta de acceso. Null si ya tenía cuenta. */
  temporaryPassword: z.string().nullable(),
  temporaryPasswordExpiresAt: UtcDateTimeSchema.nullable(),
  alreadyRegistered: z.boolean(),
});

/** Autorregistro web (nivel N1). */
export const SelfRegisterRequestSchema = z
  .object({
    documentType: DocumentTypeSchema,
    documentNumber: DocumentNumberSchema,
    documentIssueDate: FechaSchema,
    firstName: NombreSchema,
    lastName: NombreSchema,
    birthDate: FechaSchema,
    email: EmailSchema,
    phone: TelefonoSchema.nullable().optional(),
  })
  .refine((d) => d.documentIssueDate >= d.birthDate, {
    path: ['documentIssueDate'],
    message: 'La fecha de emisión no puede ser anterior a la fecha de nacimiento.',
  });

export const IdentityVerificationStatusSchema = z.enum(['PENDIENTE', 'APROBADA', 'RECHAZADA']);

export const MyIdentityVerificationSchema = z.object({
  accessLevel: AccessLevelSchema,
  request: z
    .object({
      id: UuidSchema,
      status: IdentityVerificationStatusSchema,
      rejectionReason: z.string().nullable(),
      createdAt: UtcDateTimeSchema,
      reviewedAt: UtcDateTimeSchema.nullable(),
    })
    .nullable(),
});

export const IdentityVerificationItemSchema = z.object({
  id: UuidSchema,
  userId: UuidSchema,
  documentType: DocumentTypeSchema,
  documentNumber: DocumentNumberSchema,
  fullName: z.string(),
  status: IdentityVerificationStatusSchema,
  createdAt: UtcDateTimeSchema,
});

export const IdentityVerificationFilesSchema = z.object({
  documentFrontUrl: z.string().url(),
  documentBackUrl: z.string().url(),
  selfieUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
});

export const RejectIdentityVerificationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, 'Indique un motivo de al menos 10 caracteres.')
    .max(240, 'El motivo no puede superar los 240 caracteres.'),
});

export type AccessLevel = z.infer<typeof AccessLevelSchema>;
export type RegisterPatientAtDeskRequest = z.infer<typeof RegisterPatientAtDeskRequestSchema>;
export type RegisterPatientAtDeskResponse = z.infer<typeof RegisterPatientAtDeskResponseSchema>;
export type SelfRegisterRequest = z.infer<typeof SelfRegisterRequestSchema>;
export type IdentityVerificationStatus = z.infer<typeof IdentityVerificationStatusSchema>;
export type MyIdentityVerification = z.infer<typeof MyIdentityVerificationSchema>;
export type IdentityVerificationItem = z.infer<typeof IdentityVerificationItemSchema>;
export type IdentityVerificationFiles = z.infer<typeof IdentityVerificationFilesSchema>;
export type RejectIdentityVerification = z.infer<typeof RejectIdentityVerificationSchema>;
