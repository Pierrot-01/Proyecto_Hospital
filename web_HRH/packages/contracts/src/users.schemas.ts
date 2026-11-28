import { z } from 'zod';
import {
  DocumentNumberSchema,
  DocumentTypeSchema,
  EmailSchema,
  PaginationSchema,
  PaginatedSchema,
  RoleCodeSchema,
  UserStatusSchema,
  UtcDateTimeSchema,
  UuidSchema,
} from './common.schemas';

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

export type CreateUserRequest = z.infer<typeof CreateUserRequestSchema>;
export type UpdateUserRequest = z.infer<typeof UpdateUserRequestSchema>;
export type AssignRolesRequest = z.infer<typeof AssignRolesRequestSchema>;
export type UserSummary = z.infer<typeof UserSummarySchema>;
export type UserListQuery = z.infer<typeof UserListQuerySchema>;
export type UserListResponse = z.infer<typeof UserListResponseSchema>;
