import {
  AccessiblePatientContextsResponseSchema,
  DiagnosticResultItemSchema,
  DownloadAssetResponseSchema,
  DownloadResultResponseSchema,
  type AccessiblePatientContextsResponse,
  type DiagnosticResultItem,
  type DiagnosticServiceType,
  type DownloadAssetResponse,
  type DownloadResultResponse,
} from '@hhrh/contracts';
import { z } from 'zod';
import { apiFetch } from '../../../shared/lib/http-client';

export const deliveryApi = {
  async listContexts(signal?: AbortSignal): Promise<AccessiblePatientContextsResponse> {
    const data = await apiFetch<unknown>(
      '/diagnostics/results/contexts',
      signal ? { signal } : {},
    );
    return AccessiblePatientContextsResponseSchema.parse(data);
  },

  async listPatientResults(
    patientId: string,
    serviceType?: DiagnosticServiceType,
    signal?: AbortSignal,
  ): Promise<DiagnosticResultItem[]> {
    const qs = serviceType ? `?serviceType=${encodeURIComponent(serviceType)}` : '';
    const data = await apiFetch<unknown>(
      `/diagnostics/results/patient/${encodeURIComponent(patientId)}${qs}`,
      signal ? { signal } : {},
    );
    return z.array(DiagnosticResultItemSchema).parse(data);
  },

  async getReportDownloadUrl(
    resultId: string,
    signal?: AbortSignal,
  ): Promise<DownloadResultResponse> {
    const data = await apiFetch<unknown>(
      `/diagnostics/results/${encodeURIComponent(resultId)}/download`,
      signal ? { signal } : {},
    );
    return DownloadResultResponseSchema.parse(data);
  },

  async getAssetDownloadUrl(
    resultId: string,
    assetId: string,
    signal?: AbortSignal,
  ): Promise<DownloadAssetResponse> {
    const data = await apiFetch<unknown>(
      `/diagnostics/results/${encodeURIComponent(resultId)}/assets/${encodeURIComponent(assetId)}/download`,
      signal ? { signal } : {},
    );
    return DownloadAssetResponseSchema.parse(data);
  },
};
