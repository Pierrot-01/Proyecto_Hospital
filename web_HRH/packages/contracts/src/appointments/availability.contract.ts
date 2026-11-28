import { z } from 'zod';
import { UuidSchema } from '../common.schemas';

export const AvailabilityQuerySchema = z.object({
  specialtyId: UuidSchema.optional(),
  doctorId: UuidSchema.optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (YYYY-MM-DD).'),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (YYYY-MM-DD).'),
});

export const AvailableSlotSchema = z.object({
  doctorId: UuidSchema,
  doctorName: z.string().min(1),
  cmpNumber: z.string().min(1),
  specialtyId: UuidSchema,
  specialtyName: z.string().min(1),
  dateTime: z.string().datetime({ offset: true, message: 'Se espera fecha y hora ISO 8601 con zona horaria.' }),
  consultorio: z.string().min(1),
  durationMinutes: z.number().int().positive(),
});

export const AvailabilityResponseSchema = z.object({
  slots: z.array(AvailableSlotSchema),
  total: z.number().int().min(0),
});

export type AvailabilityQuery = z.infer<typeof AvailabilityQuerySchema>;
export type AvailableSlot = z.infer<typeof AvailableSlotSchema>;
export type AvailabilityResponse = z.infer<typeof AvailabilityResponseSchema>;
