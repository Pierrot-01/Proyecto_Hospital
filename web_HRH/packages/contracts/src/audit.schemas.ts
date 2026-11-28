import { z } from 'zod';
import {
  AuditEventTypeSchema,
  AuditResultSchema,
  AuditScopeTypeSchema,
  PaginationSchema,
  PaginatedSchema,
  RoleCodeSchema,
  UtcDateTimeSchema,
  UuidSchema,
} from './common.schemas';

export const AuditEventQuerySchema = PaginationSchema.extend({
  from: UtcDateTimeSchema.optional(),
  to: UtcDateTimeSchema.optional(),
  actorUserId: UuidSchema.optional(),
  eventType: AuditEventTypeSchema.optional(),
  resourceType: z.string().max(40).optional(),
  resourceId: z.string().max(64).optional(),
  result: AuditResultSchema.optional(),
}).refine((value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to), {
  message: 'El rango de fechas es inválido.',
  path: ['to'],
});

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
  ipOrigin: z.string().min(3).max(45),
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

export type AuditEventQuery = z.infer<typeof AuditEventQuerySchema>;
export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type AuditEventListResponse = z.infer<typeof AuditEventListResponseSchema>;
export type CreateAuditScopeRequest = z.infer<typeof CreateAuditScopeRequestSchema>;
export type AuditScope = z.infer<typeof AuditScopeSchema>;
export type AuditScopeListResponse = z.infer<typeof AuditScopeListResponseSchema>;
