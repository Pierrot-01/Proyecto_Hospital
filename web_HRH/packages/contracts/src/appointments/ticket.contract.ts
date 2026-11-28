import { z } from 'zod';
import { UuidSchema } from '../common.schemas';

export const AppointmentTicketSchema = z.object({
  appointmentId: UuidSchema,
  ticketCode: z.string().min(1),
  hospitalName: z.string().default('Hospital Regional Docente de Las Mercedes - Chiclayo'),
  patient: z.object({
    id: UuidSchema,
    fullName: z.string().min(1),
    documentType: z.string().min(1),
    documentNumber: z.string().min(1),
  }),
  doctor: z.object({
    id: UuidSchema,
    fullName: z.string().min(1),
    cmpNumber: z.string().min(1),
    specialty: z.string().min(1),
  }),
  schedule: z.object({
    dateTime: z.string().datetime({ offset: true }),
    dateFormatted: z.string().min(1),
    timeFormatted: z.string().min(1),
    consultorio: z.string().min(1),
  }),
  bookingChannel: z.enum(['WEB', 'VENTANILLA']),
  issuedAt: z.string().datetime({ offset: true }),
  instructions: z.array(z.string()),
  qrPayload: z.string().min(1),
});

export type AppointmentTicket = z.infer<typeof AppointmentTicketSchema>;
