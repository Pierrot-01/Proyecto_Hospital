import { z } from 'zod';
import {
  DocumentNumberSchema,
  DocumentTypeSchema,
  PaginationSchema,
  PaginatedSchema,
  RepresentationScopeSchema,
  RepresentationStatusSchema,
  UtcDateTimeSchema,
  UuidSchema,
} from './common.schemas';

export const CreateRepresentationRequestSchema = z
  .object({
    patientId: UuidSchema,
    representativeDocumentType: DocumentTypeSchema,
    representativeDocumentNumber: DocumentNumberSchema,
    scopes: z.array(RepresentationScopeSchema).min(1),
    startsAt: UtcDateTimeSchema,
    endsAt: UtcDateTimeSchema,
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
    verificationReference: z.string().trim().min(1),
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


export type CreateRepresentationRequest = z.infer<typeof CreateRepresentationRequestSchema>;
export type ApproveRepresentationRequest = z.infer<typeof ApproveRepresentationRequestSchema>;
export type RejectRepresentationRequest = z.infer<typeof RejectRepresentationRequestSchema>;
export type RevokeRepresentationRequest = z.infer<typeof RevokeRepresentationRequestSchema>;
export type RepresentationSummary = z.infer<typeof RepresentationSummarySchema>;
export type RepresentationListQuery = z.infer<typeof RepresentationListQuerySchema>;
export type RepresentationListResponse = z.infer<typeof RepresentationListResponseSchema>;
