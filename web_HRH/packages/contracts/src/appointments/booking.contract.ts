import { z } from 'zod';
import { PaginationSchema, UuidSchema } from '../common.schemas';

export const BookingChannelSchema = z.enum(['WEB', 'VENTANILLA']);

export const AppointmentStatusSchema = z.enum([
  'RESERVADA',
  'CANCELADA',
  'CANCELADA_HOSPITAL',
  'ATENDIDA',
  'AUSENTE',
]);

export const BookAppointmentInputSchema = z.object({
  patientId: UuidSchema.optional(),
  doctorId: UuidSchema,
  specialtyId: UuidSchema,
  dateTime: z
    .string()
    .datetime({ offset: true, message: 'Se espera fecha y hora ISO 8601 con zona horaria.' })
    .refine(
      (val) => {
        const d = new Date(val);
        return !isNaN(d.getTime()) && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
      },
      {
        message: 'La fecha y hora de la cita debe corresponder exactamente al inicio de un cupo válido (segundos y milisegundos deben ser cero).',
      },
    ),
  bookingChannel: BookingChannelSchema.default('WEB'),
});

export const CancelAppointmentInputSchema = z.object({
  reason: z
    .string()
    .min(5, 'El motivo de cancelación debe tener al menos 5 caracteres.')
    .max(255, 'El motivo no puede superar los 255 caracteres.'),
});

export const AppointmentResponseSchema = z.object({
  id: UuidSchema,
  code: z.string().min(1),
  patientId: UuidSchema,
  patientName: z.string().min(1),
  patientDocument: z.string().min(1),
  doctorId: UuidSchema,
  doctorName: z.string().min(1),
  specialtyId: UuidSchema,
  specialtyName: z.string().min(1),
  dateTime: z.string().datetime({ offset: true }),
  status: AppointmentStatusSchema,
  consultorio: z.string().min(1),
  bookingChannel: BookingChannelSchema,
  cancellationReason: z.string().nullable().optional(),
  cancelledAt: z.string().datetime({ offset: true }).nullable().optional(),
  createdAt: z.string().datetime({ offset: true }),
  canCancel: z.boolean(),
});

export const ListAppointmentsQuerySchema = PaginationSchema.extend({
  patientId: UuidSchema.optional(),
  status: AppointmentStatusSchema.optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const PaginatedAppointmentsResponseSchema = z.object({
  items: z.array(AppointmentResponseSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
});

export type BookingChannel = z.infer<typeof BookingChannelSchema>;
export type AppointmentStatus = z.infer<typeof AppointmentStatusSchema>;
export type BookAppointmentInput = z.infer<typeof BookAppointmentInputSchema>;
export type CancelAppointmentInput = z.infer<typeof CancelAppointmentInputSchema>;
export type AppointmentResponse = z.infer<typeof AppointmentResponseSchema>;
export type ListAppointmentsQuery = z.infer<typeof ListAppointmentsQuerySchema>;
export type PaginatedAppointmentsResponse = z.infer<typeof PaginatedAppointmentsResponseSchema>;
