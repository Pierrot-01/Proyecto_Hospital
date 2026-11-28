import { sql } from 'drizzle-orm';
import {
  bigserial,
  bigint,
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const userStatusEnum = pgEnum('user_status', ['ACTIVO', 'INACTIVO', 'BLOQUEADO']);
export const sessionStatusEnum = pgEnum('session_status', [
  'ACTIVA',
  'CERRADA',
  'EXPIRADA',
  'REVOCADA',
]);
export const representationStatusEnum = pgEnum('representation_status', [
  'PENDIENTE',
  'ACTIVA',
  'RECHAZADA',
  'REVOCADA',
  'VENCIDA',
]);
export const representationScopeEnum = pgEnum('representation_scope', [
  'CITAS',
  'RESULTADOS',
  'DATOS_PERSONALES',
]);
export const permissionScopeEnum = pgEnum('permission_scope', [
  'GLOBAL',
  'SELF',
  'REPRESENTED',
  'ASSIGNED',
  'SCOPED',
]);
export const auditResultEnum = pgEnum('audit_result', ['SUCCESS', 'DENIED', 'ERROR']);
export const auditorScopeTypeEnum = pgEnum('auditor_scope_type', ['MODULE', 'PATIENT']);
export const outboxStatusEnum = pgEnum('outbox_status', [
  'PENDING',
  'PROCESSING',
  'SENT',
  'FAILED',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    documentType: varchar('document_type', { length: 12 }).notNull(),
    documentNumber: varchar('document_number', { length: 20 }).notNull(),
    firstName: varchar('first_name', { length: 120 }).notNull(),
    lastName: varchar('last_name', { length: 120 }).notNull(),
    email: varchar('email', { length: 254 }),
    phone: varchar('phone', { length: 20 }),
    passwordHash: text('password_hash').notNull(),
    status: userStatusEnum('status').notNull().default('INACTIVO'),
    failedAttempts: smallint('failed_attempts').notNull().default(0),
    lastFailedAt: timestamp('last_failed_at', { withTimezone: true }),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    version: integer('version').notNull().default(1),
  },
  (table) => [
    uniqueIndex('uq_users_document').on(table.documentType, table.documentNumber),
    uniqueIndex('uq_users_email')
      .on(table.email)
      .where(sql`${table.email} is not null`),
    index('ix_users_status').on(table.status),
    index('ix_users_locked_until')
      .on(table.lockedUntil)
      .where(sql`${table.lockedUntil} is not null`),
  ],
);

export const roles = pgTable('roles', {
  code: varchar('code', { length: 32 }).primaryKey(),
  name: varchar('name', { length: 80 }).notNull().unique(),
  description: varchar('description', { length: 240 }).notNull(),
  isSystem: boolean('is_system').notNull().default(true),
});

export const permissions = pgTable(
  'permissions',
  {
    code: varchar('code', { length: 64 }).primaryKey(),
    resource: varchar('resource', { length: 40 }).notNull(),
    action: varchar('action', { length: 40 }).notNull(),
    scopeType: permissionScopeEnum('scope_type').notNull(),
    description: varchar('description', { length: 240 }).notNull(),
  },
  (table) => [index('ix_permissions_resource_action').on(table.resource, table.action)],
);

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleCode: varchar('role_code', { length: 32 })
      .notNull()
      .references(() => roles.code, { onDelete: 'restrict' }),
    permissionCode: varchar('permission_code', { length: 64 })
      .notNull()
      .references(() => permissions.code, { onDelete: 'restrict' }),
  },
  (table) => [primaryKey({ columns: [table.roleCode, table.permissionCode] })],
);

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleCode: varchar('role_code', { length: 32 })
      .notNull()
      .references(() => roles.code, { onDelete: 'restrict' }),
    assignedBy: uuid('assigned_by').references(() => users.id, { onDelete: 'set null' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleCode] })],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refreshTokenHash: char('refresh_token_hash', { length: 64 }).notNull().unique(),
    csrfSecretHash: char('csrf_secret_hash', { length: 64 }).notNull(),
    ipOrigin: varchar('ip_origin', { length: 45 }).notNull(),
    userAgent: varchar('user_agent', { length: 400 }),
    status: sessionStatusEnum('status').notNull().default('ACTIVA'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    absoluteExpiresAt: timestamp('absolute_expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedReason: varchar('revoked_reason', { length: 120 }),
  },
  (table) => [
    index('ix_sessions_user_status').on(table.userId, table.status),
    index('ix_sessions_expiry')
      .on(table.absoluteExpiresAt)
      .where(sql`${table.status} = 'ACTIVA'`),
  ],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
    requestedIp: varchar('requested_ip', { length: 45 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_password_reset_active')
      .on(table.userId)
      .where(sql`${table.usedAt} is null`),
  ],
);

export const patients = pgTable(
  'patients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'set null' })
      .unique(),
    documentType: varchar('document_type', { length: 12 }).notNull(),
    documentNumber: varchar('document_number', { length: 20 }).notNull(),
    firstName: varchar('first_name', { length: 120 }).notNull(),
    lastName: varchar('last_name', { length: 120 }).notNull(),
    birthDate: date('birth_date').notNull(),
    legalGuardianUserId: uuid('legal_guardian_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_patients_document').on(table.documentType, table.documentNumber),
    index('ix_patients_user_id').on(table.userId),
  ],
);

export const representations = pgTable(
  'representations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'restrict' }),
    representativeUserId: uuid('representative_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: representationStatusEnum('status').notNull().default('PENDIENTE'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    verificationReference: text('verification_reference'),
    verificationSource: varchar('verification_source', { length: 64 }),
    grantedBy: uuid('granted_by').references(() => users.id, { onDelete: 'set null' }),
    rejectedBy: uuid('rejected_by').references(() => users.id, { onDelete: 'set null' }),
    rejectedAt: timestamp('rejected_at', { withTimezone: true }),
    revokedBy: uuid('revoked_by').references(() => users.id, { onDelete: 'set null' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    rejectionReason: varchar('rejection_reason', { length: 240 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_representation_active')
      .on(table.patientId, table.representativeUserId)
      .where(sql`${table.status} = 'ACTIVA'`),
    index('ix_representations_representative').on(table.representativeUserId, table.status),
    index('ix_representations_patient').on(table.patientId, table.status),
    index('ix_representations_expiry')
      .on(table.endsAt)
      .where(sql`${table.status} = 'ACTIVA'`),
  ],
);

export const representationScopes = pgTable(
  'representation_scopes',
  {
    representationId: uuid('representation_id')
      .notNull()
      .references(() => representations.id, { onDelete: 'cascade' }),
    scopeCode: representationScopeEnum('scope_code').notNull(),
  },
  (table) => [primaryKey({ columns: [table.representationId, table.scopeCode] })],
);

export const representationEvidence = pgTable(
  'representation_evidence',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    representationId: uuid('representation_id')
      .notNull()
      .references(() => representations.id, { onDelete: 'cascade' }),
    objectKey: text('object_key').notNull().unique(),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    sha256: char('sha256', { length: 64 }).notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ix_representation_evidence_representation').on(table.representationId)],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').primaryKey(),
    sequence: bigserial('sequence', { mode: 'number' }).notNull().unique(),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRoles: text('actor_roles').array().notNull().default(sql`'{}'::text[]`),
    action: varchar('action', { length: 80 }).notNull(),
    resourceType: varchar('resource_type', { length: 40 }).notNull(),
    resourceId: varchar('resource_id', { length: 64 }),
    result: auditResultEnum('result').notNull(),
    ipOrigin: varchar('ip_origin', { length: 45 }).notNull(),
    userAgent: varchar('user_agent', { length: 400 }),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    prevHash: char('prev_hash', { length: 64 }),
    hash: char('hash', { length: 64 }).notNull().unique(),
  },
  (table) => [
    index('ix_audit_actor_time').on(table.actorUserId, table.occurredAt),
    index('ix_audit_resource_time').on(table.resourceType, table.resourceId, table.occurredAt),
    index('ix_audit_type_time').on(table.eventType, table.occurredAt),
    index('ix_audit_occurred').on(table.occurredAt),
  ],
);

export const auditorScopes = pgTable(
  'auditor_scopes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    auditorUserId: uuid('auditor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scopeType: auditorScopeTypeEnum('scope_type').notNull(),
    scopeRef: varchar('scope_ref', { length: 64 }).notNull(),
    grantedBy: uuid('granted_by').references(() => users.id, { onDelete: 'set null' }),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('uq_auditor_scope_active')
      .on(table.auditorUserId, table.scopeType, table.scopeRef)
      .where(sql`${table.revokedAt} is null`),
  ],
);

export const outbox = pgTable(
  'outbox',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    status: outboxStatusEnum('status').notNull().default('PENDING'),
    attempts: smallint('attempts').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    lastError: text('last_error'),
  },
  (table) => [
    index('ix_outbox_pending')
      .on(table.nextAttemptAt)
      .where(sql`${table.status} in ('PENDING','PROCESSING')`),
  ],
);
