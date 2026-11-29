import { z } from 'zod';
import { PaginationSchema, UuidSchema } from '../common.schemas';

export const Sha256HexSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/i, 'Se requiere un hash SHA-256 hexadecimal de 64 caracteres.');

export const DiagnosticServiceTypeSchema = z.enum(['LABORATORIO', 'IMAGENES']);
export const DiagnosticStatusSchema = z.enum(['PENDIENTE_VALIDACION', 'VALIDADO', 'RECHAZADO']);

export const UploadLabResultSchema = z.object({
  patientDocument: z
    .string()
    .min(8, 'El documento debe tener al menos 8 caracteres.')
    .max(12, 'El documento no puede superar los 12 caracteres.'),
  patientId: UuidSchema.optional(),
  area: z
    .string()
    .min(2, 'El área de laboratorio debe tener al menos 2 caracteres.')
    .max(50, 'El área no puede superar los 50 caracteres.'),
  examCode: z
    .string()
    .min(2, 'El código de examen debe tener al menos 2 caracteres.')
    .max(50, 'El código de examen no puede superar los 50 caracteres.'),
  examName: z
    .string()
    .min(3, 'El nombre de examen debe tener al menos 3 caracteres.')
    .max(150, 'El nombre de examen no puede superar los 150 caracteres.'),
});

export const UploadLabResultResponseSchema = z.object({
  id: UuidSchema,
  status: DiagnosticStatusSchema,
  hashSha256: Sha256HexSchema,
  version: z.number().int().min(1),
});

export const UploadImagingStudySchema = z.object({
  patientDocument: z
    .string()
    .min(8, 'El documento debe tener al menos 8 caracteres.')
    .max(12, 'El documento no puede superar los 12 caracteres.'),
  patientId: UuidSchema.optional(),
  modality: z
    .string()
    .min(2, 'La modalidad diagnóstica debe tener al menos 2 caracteres.')
    .max(50, 'La modalidad no puede superar los 50 caracteres.'),
  studyCode: z
    .string()
    .min(2, 'El código de estudio debe tener al menos 2 caracteres.')
    .max(50, 'El código de estudio no puede superar los 50 caracteres.'),
  studyName: z
    .string()
    .min(3, 'El nombre de estudio debe tener al menos 3 caracteres.')
    .max(150, 'El nombre de estudio no puede superar los 150 caracteres.'),
});

export const UploadImagingStudyResponseSchema = z.object({
  id: UuidSchema,
  status: DiagnosticStatusSchema,
  hashSha256: Sha256HexSchema,
  version: z.number().int().min(1),
  assetsCount: z.number().int().min(0).max(3),
});

const PositiveVersionFieldSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val) : val),
  z
    .number({ invalid_type_error: 'expectedVersion debe ser un número entero.' })
    .int('expectedVersion debe ser un número entero.')
    .min(1, 'expectedVersion debe ser mayor o igual a 1.'),
);

export const RectifyLabResultSchema = z.object({
  expectedVersion: PositiveVersionFieldSchema,
});

export const RectifyImagingStudySchema = z.object({
  expectedVersion: PositiveVersionFieldSchema,
  replaceImages: z.preprocess(
    (val) => {
      if (val === 'true' || val === true) return true;
      if (val === 'false' || val === false) return false;
      return undefined;
    },
    z.boolean().optional(),
  ),
});

export const RectifyDiagnosticResultResponseSchema = z.object({
  id: UuidSchema,
  status: DiagnosticStatusSchema,
  hashSha256: Sha256HexSchema,
  version: z.number().int().min(1),
  assetsCount: z.number().int().min(0).max(3).optional(),
});

export const ListPendingValidationQuerySchema = z.object({
  serviceType: DiagnosticServiceTypeSchema.optional(),
});

export const PreviewAssetUrlItemSchema = z.object({
  assetId: UuidSchema,
  fileName: z.string().min(1),
  mimeType: z.enum(['image/jpeg', 'image/png']),
  sizeBytes: z.number().int().min(1).max(5 * 1024 * 1024),
  assetOrder: z.number().int().min(1).max(3),
  previewUrl: z.string().url(),
});

export const PreviewValidationResponseSchema = z.object({
  resultId: UuidSchema,
  status: DiagnosticStatusSchema,
  version: z.number().int().min(1),
  serviceType: DiagnosticServiceTypeSchema,
  examCode: z.string().min(2).max(50),
  examName: z.string().min(3).max(150),
  reportPreviewUrl: z.string().url(),
  reportFileName: z.string().min(1),
  reportHashSha256: Sha256HexSchema,
  expiresInSeconds: z.number().int().min(1).max(900),
  assets: z.array(PreviewAssetUrlItemSchema),
});

export const ValidateReportSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT']),
    expectedVersion: z.number().int().min(1).optional(),
    rejectionReason: z
      .string()
      .min(10, 'El motivo de observación/rechazo debe tener al menos 10 caracteres.')
      .max(500, 'El motivo de observación no puede superar los 500 caracteres.')
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.action === 'REJECT' && (!val.rejectionReason || val.rejectionReason.trim().length < 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'El motivo de observación/rechazo es obligatorio y debe tener al menos 10 caracteres.',
      });
    }
  });

export const DiagnosticAssetDtoSchema = z.object({
  id: UuidSchema,
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  assetOrder: z.number().int(),
});

export const DiagnosticResultItemSchema = z.object({
  id: UuidSchema,
  patientId: UuidSchema,
  patientDocument: z.string().optional(),
  patientName: z.string().optional(),
  serviceType: DiagnosticServiceTypeSchema,
  areaOrModality: z.string(),
  examCode: z.string(),
  examName: z.string(),
  status: DiagnosticStatusSchema,
  version: z.number().int().min(1),
  displayStatus: z.string(),
  canDownload: z.boolean(),
  doctorName: z.string().nullable().optional(),
  doctorCmp: z.string().nullable().optional(),
  validatedAt: z.string().datetime({ offset: true }).nullable().optional(),
  qrPayload: z.string().nullable().optional(),
  rejectionReason: z.string().nullable().optional(),
  assets: z.array(DiagnosticAssetDtoSchema).optional(),
  createdAt: z.string().datetime({ offset: true }),
});

export const DownloadResultResponseSchema = z.object({
  resultId: UuidSchema,
  downloadUrl: z.string().url(),
  expiresInSeconds: z.number().int().min(1).max(900),
  fileName: z.string(),
  mimeType: z.string(),
});

export const DownloadAssetResponseSchema = z.object({
  resultId: UuidSchema,
  assetId: UuidSchema,
  downloadUrl: z.string().url(),
  expiresInSeconds: z.number().int().min(1).max(900),
  fileName: z.string(),
  mimeType: z.string(),
});

export const ListPatientResultsQuerySchema = PaginationSchema.extend({
  patientId: UuidSchema.optional(),
  serviceType: DiagnosticServiceTypeSchema.optional(),
});

export const ListServiceResultsQuerySchema = z.object({
  status: DiagnosticStatusSchema.optional(),
  patientDocument: z.string().trim().min(1).max(12).optional(),
});

export const AccessiblePatientContextSchema = z.object({
  patientId: UuidSchema,
  documentNumber: z.string().min(1).max(20),
  fullName: z.string().min(1).max(240),
  relation: z.enum(['TITULAR', 'REPRESENTADO']),
  representationId: UuidSchema.nullable().optional(),
  endsAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const AccessiblePatientContextsResponseSchema = z.object({
  contexts: z.array(AccessiblePatientContextSchema),
});

export type DiagnosticServiceType = z.infer<typeof DiagnosticServiceTypeSchema>;
export type DiagnosticStatus = z.infer<typeof DiagnosticStatusSchema>;
export type UploadLabResultInput = z.infer<typeof UploadLabResultSchema>;
export type UploadLabResultResponse = z.infer<typeof UploadLabResultResponseSchema>;
export type UploadImagingStudyInput = z.infer<typeof UploadImagingStudySchema>;
export type UploadImagingStudyResponse = z.infer<typeof UploadImagingStudyResponseSchema>;
export type RectifyLabResultInput = z.infer<typeof RectifyLabResultSchema>;
export type RectifyImagingStudyInput = z.infer<typeof RectifyImagingStudySchema>;
export type RectifyDiagnosticResultResponse = z.infer<typeof RectifyDiagnosticResultResponseSchema>;
export type ListPendingValidationQuery = z.infer<typeof ListPendingValidationQuerySchema>;
export type PreviewAssetUrlItem = z.infer<typeof PreviewAssetUrlItemSchema>;
export type PreviewValidationResponse = z.infer<typeof PreviewValidationResponseSchema>;
export type ValidateReportInput = z.infer<typeof ValidateReportSchema>;
export type DiagnosticAssetDto = z.infer<typeof DiagnosticAssetDtoSchema>;
export type DiagnosticResultItem = z.infer<typeof DiagnosticResultItemSchema>;
export type DownloadResultResponse = z.infer<typeof DownloadResultResponseSchema>;
export type DownloadAssetResponse = z.infer<typeof DownloadAssetResponseSchema>;
export type ListPatientResultsQuery = z.infer<typeof ListPatientResultsQuerySchema>;
export type ListServiceResultsQuery = z.infer<typeof ListServiceResultsQuerySchema>;
export type AccessiblePatientContext = z.infer<typeof AccessiblePatientContextSchema>;
export type AccessiblePatientContextsResponse = z.infer<
  typeof AccessiblePatientContextsResponseSchema
>;

/**
 * Especialidad médica que informa y firma cada servicio de apoyo al diagnóstico.
 *
 * En la práctica clínica el estudio lo realiza un tecnólogo médico, pero el informe oficial
 * lo firma el especialista del servicio: el médico radiólogo (imágenes) o el médico patólogo
 * clínico (laboratorio). Los valores son códigos de la tabla `specialties`.
 */
export const ESPECIALIDAD_INFORMANTE_POR_SERVICIO = {
  IMAGENES: 'RADIOLOGIA',
  LABORATORIO: 'PATOLOGIA_CLINICA',
} as const satisfies Record<DiagnosticServiceType, string>;

/** Códigos de especialidades de apoyo al diagnóstico (no atienden consulta externa). */
export const CODIGOS_ESPECIALIDAD_DIAGNOSTICA: readonly string[] = Object.values(
  ESPECIALIDAD_INFORMANTE_POR_SERVICIO,
);

/** Servicios cuyos estudios puede informar un médico con la especialidad indicada. */
export function serviciosQueInforma(
  codigoEspecialidad: string | null | undefined,
): DiagnosticServiceType[] {
  if (!codigoEspecialidad) return [];
  return (
    Object.entries(ESPECIALIDAD_INFORMANTE_POR_SERVICIO) as [DiagnosticServiceType, string][]
  )
    .filter(([, codigo]) => codigo === codigoEspecialidad)
    .map(([servicio]) => servicio);
}
