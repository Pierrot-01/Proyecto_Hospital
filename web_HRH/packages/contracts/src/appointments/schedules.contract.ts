import { z } from 'zod';
import { PaginationSchema, UuidSchema } from '../common.schemas';

export const CreateSpecialtySchema = z.object({
  code: z
    .string()
    .min(2, 'El código debe tener al menos 2 caracteres.')
    .max(32, 'El código no puede superar los 32 caracteres.')
    .regex(/^[A-Z0-9_-]+$/, 'El código solo puede contener letras mayúsculas, números, guiones y guiones bajos.'),
  name: z
    .string()
    .min(3, 'El nombre debe tener al menos 3 caracteres.')
    .max(100, 'El nombre no puede superar los 100 caracteres.'),
  description: z
    .string()
    .min(5, 'La descripción debe tener al menos 5 caracteres.')
    .max(255, 'La descripción no puede superar los 255 caracteres.'),
});

export const UpdateSpecialtySchema = z.object({
  name: z
    .string()
    .min(3, 'El nombre debe tener al menos 3 caracteres.')
    .max(100, 'El nombre no puede superar los 100 caracteres.')
    .optional(),
  description: z
    .string()
    .min(5, 'La descripción debe tener al menos 5 caracteres.')
    .max(255, 'La descripción no puede superar los 255 caracteres.')
    .optional(),
  active: z.boolean().optional(),
});

export const SpecialtyResponseSchema = z.object({
  id: UuidSchema,
  code: z.string(),
  name: z.string(),
  description: z.string(),
  active: z.boolean(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});

export const RegisterDoctorSchema = z.object({
  userId: UuidSchema,
  specialtyId: UuidSchema,
  cmpNumber: z
    .string()
    .min(4, 'El número de CMP debe tener al menos 4 caracteres.')
    .max(20, 'El número de CMP no puede superar los 20 caracteres.'),
  rneNumber: z.string().max(20).optional(),
});

export const DoctorResponseSchema = z.object({
  id: UuidSchema,
  userId: UuidSchema,
  fullName: z.string(),
  cmpNumber: z.string(),
  rneNumber: z.string().nullable().optional(),
  specialtyId: UuidSchema,
  specialtyName: z.string(),
  active: z.boolean(),
  createdAt: z.string().datetime({ offset: true }),
});

export const ConfigureScheduleSchema = z.object({
  doctorId: UuidSchema,
  dayOfWeek: z.number().int().min(1, 'Día de semana 1 es Lunes').max(7, 'Día de semana 7 es Domingo'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Formato de hora inicio inválido (HH:mm)'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Formato de hora fin inválido (HH:mm)'),
  slotDurationMinutes: z.number().int().min(5).max(120).default(20),
  consultorio: z
    .string()
    .min(2, 'El consultorio debe tener al menos 2 caracteres.')
    .max(80, 'El consultorio no puede superar los 80 caracteres.'),
});

/** El médico configura su propia agenda: el doctorId lo pone el servidor desde la sesión. */
export const ConfigureMyScheduleSchema = ConfigureScheduleSchema.omit({ doctorId: true });

/** Perfil del médico autenticado (su especialidad la asigna el administrador). */
export const MyDoctorProfileSchema = z.object({
  doctorId: UuidSchema,
  fullName: z.string(),
  cmpNumber: z.string(),
  specialtyId: UuidSchema,
  specialtyName: z.string(),
  active: z.boolean(),
});

export const ScheduleResponseSchema = z.object({
  id: UuidSchema,
  doctorId: UuidSchema,
  doctorName: z.string(),
  cmpNumber: z.string(),
  specialtyId: UuidSchema,
  specialtyName: z.string(),
  dayOfWeek: z.number().int().min(1).max(7),
  startTime: z.string(),
  endTime: z.string(),
  slotDurationMinutes: z.number().int(),
  consultorio: z.string(),
  active: z.boolean(),
  createdAt: z.string().datetime({ offset: true }),
});

export const ListSchedulesQuerySchema = PaginationSchema.extend({
  doctorId: UuidSchema.optional(),
  specialtyId: UuidSchema.optional(),
  dayOfWeek: z.coerce.number().int().min(1).max(7).optional(),
});

export type CreateSpecialtyInput = z.infer<typeof CreateSpecialtySchema>;
export type UpdateSpecialtyInput = z.infer<typeof UpdateSpecialtySchema>;
export type SpecialtyResponse = z.infer<typeof SpecialtyResponseSchema>;
export type RegisterDoctorInput = z.infer<typeof RegisterDoctorSchema>;
export type DoctorResponse = z.infer<typeof DoctorResponseSchema>;
export type ConfigureScheduleInput = z.infer<typeof ConfigureScheduleSchema>;
export type ScheduleResponse = z.infer<typeof ScheduleResponseSchema>;
export type ConfigureMyScheduleInput = z.infer<typeof ConfigureMyScheduleSchema>;
export type MyDoctorProfile = z.infer<typeof MyDoctorProfileSchema>;
export type ListSchedulesQuery = z.infer<typeof ListSchedulesQuerySchema>;
