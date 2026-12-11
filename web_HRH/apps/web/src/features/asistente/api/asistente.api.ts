import { RagQueryInputSchema, RagQueryResponseSchema, type RagQueryResponse } from '@hhrh/contracts';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

/** Asistente informativo (RAG): responde con información oficial del hospital y del portal. */
export const asistenteApi = {
  async preguntar(query: string): Promise<RagQueryResponse> {
    const body = RagQueryInputSchema.parse({ query });
    await asegurarCsrf();
    const data = await apiFetch<unknown>('/rag/query', { method: 'POST', body, csrf: true, skipSessionEvent: true });
    return RagQueryResponseSchema.parse(data);
  },
};
