import {
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { patients, users } from '../../../identity/infrastructure/persistence/schema';
import { doctors } from '../../../appointments/infrastructure/persistence/schema';

export const diagnosticServiceTypeEnum = pgEnum('diagnostic_service_type', [
  'LABORATORIO',
  'IMAGENES',
]);

export const diagnosticStatusEnum = pgEnum('diagnostic_status', [
  'PENDIENTE_VALIDACION',
  'VALIDADO',
  'RECHAZADO',
]);

export const diagnosticResults = pgTable(
  'diagnostic_results',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'restrict' }),
    serviceType: diagnosticServiceTypeEnum('service_type').notNull(),
    areaOrModality: varchar('area_or_modality', { length: 50 }).notNull(),
    examCode: varchar('exam_code', { length: 50 }).notNull(),
    examName: varchar('exam_name', { length: 150 }).notNull(),
    status: diagnosticStatusEnum('status').notNull().default('PENDIENTE_VALIDACION'),
    uploadedByUserId: uuid('uploaded_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reportFileKey: varchar('report_file_key', { length: 255 }).notNull(),
    reportFileName: varchar('report_file_name', { length: 255 }).notNull(),
    reportMimeType: varchar('report_mime_type', { length: 100 })
      .notNull()
      .default('application/pdf'),
    reportSizeBytes: integer('report_size_bytes').notNull(),
    reportHashSha256: varchar('report_hash_sha256', { length: 64 }).notNull(),
    validatedByDoctorId: uuid('validated_by_doctor_id').references(() => doctors.id, {
      onDelete: 'restrict',
    }),
    validatedAt: timestamp('validated_at', { withTimezone: true }),
    hmacSignature: varchar('hmac_signature', { length: 128 }),
    qrPayload: varchar('qr_payload', { length: 255 }),
    rejectionReason: varchar('rejection_reason', { length: 500 }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ix_diagnostic_results_patient').on(table.patientId, table.status),
    index('ix_diagnostic_results_status').on(table.status, table.serviceType),
    index('ix_diagnostic_results_hash').on(table.reportHashSha256),
  ],
);

export const diagnosticStudyAssets = pgTable(
  'diagnostic_study_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    resultId: uuid('result_id')
      .notNull()
      .references(() => diagnosticResults.id, { onDelete: 'cascade' }),
    fileKey: varchar('file_key', { length: 255 }).notNull(),
    fileName: varchar('file_name', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 50 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    hashSha256: varchar('hash_sha256', { length: 64 }).notNull(),
    assetOrder: smallint('asset_order').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ix_diagnostic_study_assets_result').on(table.resultId)],
);

export const storageCleanupCandidates = pgTable(
  'storage_cleanup_candidates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bucket: varchar('bucket', { length: 100 }).notNull().default('hospital-diagnostics'),
    objectKey: varchar('object_key', { length: 255 }).notNull(),
    resultId: uuid('result_id').references(() => diagnosticResults.id, { onDelete: 'set null' }),
    origin: varchar('origin', { length: 40 }).notNull(),
    reason: varchar('reason', { length: 255 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    attempts: smallint('attempts').notNull().default(0),
    maxAttempts: smallint('max_attempts').notNull().default(10),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    claimToken: uuid('claim_token'),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [index('ix_storage_cleanup_result').on(table.resultId)],
);
