import { z } from 'zod';
import { UuidSchema } from '../common.schemas';

export const RagQueryInputSchema = z.object({
  query: z
    .string()
    .min(3, 'La consulta debe tener al menos 3 caracteres.')
    .max(1000, 'La consulta no puede superar los 1000 caracteres.'),
  patientId: UuidSchema.optional(),
});

export const RagSourceItemSchema = z.object({
  title: z.string(),
  category: z.string(),
  excerpt: z.string(),
  score: z.number(),
  /** Enlace a la fuente oficial (gob.pe) o a la sección del portal de donde sale la respuesta. */
  url: z.string().nullable().optional(),
});

export const RagSuggestedSpecialtySchema = z.object({
  specialtyId: z.string().optional(),
  specialtyName: z.string(),
  actionUrl: z.string(),
});

export const RagQueryResponseSchema = z.object({
  answer: z.string(),
  disclaimer: z.string(),
  isEmergencyAlert: z.boolean(),
  emergencyNotice: z.string().nullable().optional(),
  suggestedSpecialty: RagSuggestedSpecialtySchema.nullable().optional(),
  sources: z.array(RagSourceItemSchema),
  /**
   * Cómo se armó la respuesta: IA = redactada por el modelo solo con las fuentes citadas;
   * TEXTO_OFICIAL = el texto verificado tal cual; REGLA = política fija (emergencia, fármacos, citas).
   */
  mode: z.enum(['IA', 'TEXTO_OFICIAL', 'REGLA']).optional(),
});

export type RagQueryInput = z.infer<typeof RagQueryInputSchema>;
export type RagSourceItem = z.infer<typeof RagSourceItemSchema>;
export type RagSuggestedSpecialty = z.infer<typeof RagSuggestedSpecialtySchema>;
export type RagQueryResponse = z.infer<typeof RagQueryResponseSchema>;
