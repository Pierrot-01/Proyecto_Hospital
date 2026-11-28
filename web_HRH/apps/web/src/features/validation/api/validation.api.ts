import {
  DiagnosticResultItemSchema,
  PreviewValidationResponseSchema,
  ValidateReportSchema,
  type DiagnosticResultItem,
  type DiagnosticServiceType,
  type PreviewValidationResponse,
  type ValidateReportInput,
} from '@hhrh/contracts';
import { z } from 'zod';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

export const validationApi = {
  async listPending(
    serviceType?: DiagnosticServiceType,
    signal?: AbortSignal,
  ): Promise<DiagnosticResultItem[]> {
    const qs = serviceType ? `?serviceType=${encodeURIComponent(serviceType)}` : '';
    const data = await apiFetch<unknown>(
      `/diagnostics/validation/pending${qs}`,
      signal ? { signal } : {},
    );
    return z.array(DiagnosticResultItemSchema).parse(data);
  },

  async preview(
    resultId: string,
    signal?: AbortSignal,
  ): Promise<PreviewValidationResponse> {
    const data = await apiFetch<unknown>(
      `/diagnostics/validation/${encodeURIComponent(resultId)}/preview`,
      signal ? { signal } : {},
    );
    return PreviewValidationResponseSchema.parse(data);
  },

  async validate(
    resultId: string,
    input: ValidateReportInput,
  ): Promise<DiagnosticResultItem> {
    const parsed = ValidateReportSchema.parse(input);
    await asegurarCsrf();
    const data = await apiFetch<unknown>(
      `/diagnostics/validation/${encodeURIComponent(resultId)}/validate`,
      {
        method: 'POST',
        body: parsed,
        csrf: true,
      },
    );
    return DiagnosticResultItemSchema.parse(data);
  },
};
