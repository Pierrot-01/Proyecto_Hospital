import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { patients, users } from '../../../identity/infrastructure/persistence/schema';

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'RESERVADA',
  'CANCELADA',
  'CANCELADA_HOSPITAL',
  'ATENDIDA',
  'AUSENTE',
]);

export const bookingChannelEnum = pgEnum('booking_channel', ['WEB', 'VENTANILLA']);

export const specialties = pgTable(
  'specialties',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 32 }).notNull().unique(),
    name: varchar('name', { length: 100 }).notNull(),
    description: varchar('description', { length: 255 }).notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ix_specialties_active').on(table.active)],
);

export const doctors = pgTable(
  'doctors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    specialtyId: uuid('specialty_id')
      .notNull()
      .references(() => specialties.id, { onDelete: 'restrict' }),
    cmpNumber: varchar('cmp_number', { length: 20 }).notNull().unique(),
    rneNumber: varchar('rne_number', { length: 20 }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ix_doctors_specialty').on(table.specialtyId, table.active),
    index('ix_doctors_user').on(table.userId),
  ],
);

export const doctorSchedules = pgTable(
  'doctor_schedules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctors.id, { onDelete: 'cascade' }),
    dayOfWeek: smallint('day_of_week').notNull(), // 1 = Lunes, 7 = Domingo
    startTime: varchar('start_time', { length: 5 }).notNull(), // "HH:mm"
    endTime: varchar('end_time', { length: 5 }).notNull(), // "HH:mm"
    slotDurationMinutes: integer('slot_duration_minutes').notNull().default(20),
    consultorio: varchar('consultorio', { length: 80 }).notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ix_doctor_schedules_doctor_day').on(table.doctorId, table.dayOfWeek, table.active),
  ],
);

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 24 }).notNull().unique(),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'restrict' }),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctors.id, { onDelete: 'restrict' }),
    specialtyId: uuid('specialty_id')
      .notNull()
      .references(() => specialties.id, { onDelete: 'restrict' }),
    dateTime: timestamp('date_time', { withTimezone: true }).notNull(),
    status: appointmentStatusEnum('status').notNull().default('RESERVADA'),
    consultorio: varchar('consultorio', { length: 80 }).notNull(),
    bookingChannel: bookingChannelEnum('booking_channel').notNull().default('WEB'),
    bookedByUserId: uuid('booked_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    cancellationReason: varchar('cancellation_reason', { length: 255 }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    version: integer('version').notNull().default(1),
  },
  (table) => [
    // REGLA DE ORO DE CONCURRENCIA: Cero doble reserva a nivel de base de datos
    uniqueIndex('uq_appointments_doctor_slot_active')
      .on(table.doctorId, table.dateTime)
      .where(sql`${table.status} NOT IN ('CANCELADA', 'CANCELADA_HOSPITAL')`),
    index('ix_appointments_patient_time').on(table.patientId, table.dateTime),
    index('ix_appointments_doctor_time').on(table.doctorId, table.dateTime),
    index('ix_appointments_status').on(table.status),
  ],
);

export const doctorScheduleBlocks = pgTable(
  'doctor_schedule_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    doctorId: uuid('doctor_id')
      .notNull()
      .references(() => doctors.id, { onDelete: 'cascade' }),
    date: varchar('date', { length: 10 }).notNull(),
    reason: text('reason').notNull(),
    blockedByUserId: uuid('blocked_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    unblockedAt: timestamp('unblocked_at', { withTimezone: true }),
    unblockedByUserId: uuid('unblocked_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
  },
  (table) => [
    uniqueIndex('uq_doctor_schedule_block_active')
      .on(table.doctorId, table.date)
      .where(sql`${table.active} = true`),
    index('ix_doctor_schedule_blocks_lookup').on(table.doctorId, table.date, table.active),
  ],
);
