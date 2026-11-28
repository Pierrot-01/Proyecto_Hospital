import { z } from 'zod';
import { UuidSchema } from '../common.schemas';

export const BlockScheduleSchema = z.object({
  doctorId: UuidSchema,
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (YYYY-MM-DD)'),
  reason: z
    .string()
    .min(5, 'El motivo de bloqueo debe tener al menos 5 caracteres.')
    .max(255, 'El motivo de bloqueo no puede superar los 255 caracteres.'),
});

export const BlockScheduleResponseSchema = z.object({
  doctorId: UuidSchema,
  date: z.string(),
  reason: z.string(),
  affectedAppointmentsCount: z.number().int().min(0),
  message: z.string(),
});

export type BlockScheduleInput = z.infer<typeof BlockScheduleSchema>;
export type BlockScheduleResponse = z.infer<typeof BlockScheduleResponseSchema>;
