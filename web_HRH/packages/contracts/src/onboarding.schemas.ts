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

/** Fecha de hoy (AAAA-MM-DD) en la hora de Perú. */
function hoyPeru(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
}

function restarAnios(fecha: string, anios: number): string {
  const [y, m, d] = fecha.split('-');
  return `${Number(y) - anios}-${m}-${d}`;
}

/** Reglas del número de documento según su tipo (solo para registrar cuentas nuevas). */
export const REGLAS_DOCUMENTO = {
  DNI: { patron: /^\d{8}$/, max: 8, mensaje: 'El DNI debe tener exactamente 8 dígitos.' },
  CE: { patron: /^[A-Z0-9]{9,12}$/, max: 12, mensaje: 'El carné de extranjería debe tener de 9 a 12 letras o dígitos.' },
  PASAPORTE: { patron: /^[A-Z0-9]{6,12}$/, max: 12, mensaje: 'El pasaporte debe tener de 6 a 12 letras o dígitos.' },
} as const;

/** Letras (con tildes y ñ), espacios simples, guion y apóstrofo. */
export const NOMBRE_MAX = 50;
const NombreSchema = z
  .string()
  .trim()
  .min(2, 'Debe tener al menos 2 letras.')
  .max(NOMBRE_MAX, `Máximo ${NOMBRE_MAX} caracteres.`)
  .regex(/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:[ '-][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*$/, 'Use solo letras, espacios simples, guion o apóstrofo.');

/** Celular peruano: 9 dígitos que empiezan con 9. */
const TelefonoSchema = z
  .string()
  .trim()
  .regex(/^9\d{8}$/, 'El celular debe tener 9 dígitos y empezar con 9.');

export const CORREO_MAX = 100;
const CorreoRegistroSchema = EmailSchema.max(CORREO_MAX, `Máximo ${CORREO_MAX} caracteres.`).transform((v) =>
  v.trim().toLowerCase(),
);

/** El formato exacto se valida según el tipo en `validarPersona`, con un mensaje específico. */
const NumeroDocumentoRegistroSchema = z
  .string()
  .trim()
  .min(1, 'Campo obligatorio.')
  .max(20, 'Máximo 20 caracteres.')
  .transform((v) => v.toUpperCase());

type DatosPersona = {
  documentType: keyof typeof REGLAS_DOCUMENTO;
  documentNumber: string;
  birthDate: string;
};

/** Reglas comunes: formato del documento según su tipo y fecha de nacimiento razonable. */
function validarPersona(d: DatosPersona, ctx: z.RefinementCtx): void {
  const regla = REGLAS_DOCUMENTO[d.documentType];
  if (!regla.patron.test(d.documentNumber)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['documentNumber'], message: regla.mensaje });
  }
  const hoy = hoyPeru();
  if (d.birthDate > hoy) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['birthDate'], message: 'La fecha de nacimiento no puede estar en el futuro.' });
  } else if (d.birthDate < restarAnios(hoy, 120)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['birthDate'], message: 'Revise la fecha de nacimiento.' });
  }
}

/** Registro asistido en ventanilla por el agente de admisión (admite menores de edad). */
export const RegisterPatientAtDeskRequestSchema = z
  .object({
    documentType: DocumentTypeSchema,
    documentNumber: NumeroDocumentoRegistroSchema,
    firstName: NombreSchema,
    lastName: NombreSchema,
    birthDate: FechaSchema,
    email: CorreoRegistroSchema.nullable().optional(),
    phone: TelefonoSchema.nullable().optional(),
  })
  .superRefine(validarPersona);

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

/** Autorregistro web (nivel N1). Solo mayores de edad: un menor se registra con su representante. */
export const SelfRegisterRequestSchema = z
  .object({
    documentType: DocumentTypeSchema,
    documentNumber: NumeroDocumentoRegistroSchema,
    documentIssueDate: FechaSchema,
    firstName: NombreSchema,
    lastName: NombreSchema,
    birthDate: FechaSchema,
    email: CorreoRegistroSchema,
    phone: TelefonoSchema.nullable().optional(),
  })
  .superRefine((d, ctx) => {
    validarPersona(d, ctx);
    const hoy = hoyPeru();
    if (d.birthDate <= hoy && d.birthDate > restarAnios(hoy, 18)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['birthDate'],
        message: 'Debe ser mayor de edad. Un menor se registra en ventanilla con su representante.',
      });
    }
    if (d.documentIssueDate > hoy) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['documentIssueDate'], message: 'La fecha de emisión no puede estar en el futuro.' });
    } else if (d.documentIssueDate < d.birthDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['documentIssueDate'],
        message: 'La fecha de emisión no puede ser anterior a la fecha de nacimiento.',
      });
    }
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
