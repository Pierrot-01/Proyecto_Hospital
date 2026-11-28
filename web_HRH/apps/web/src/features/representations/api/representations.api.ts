import type {
  ApproveRepresentationRequest,
  RejectRepresentationRequest,
  RepresentationListResponse,
  RepresentationSummary,
} from '@hhrh/contracts';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

export const representationsApi = {
  list(
    params?: { status?: string | undefined; page?: number | undefined; pageSize?: number | undefined },
    signal?: AbortSignal,
  ): Promise<RepresentationListResponse> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    const options = signal ? { signal } : {};
    return apiFetch<RepresentationListResponse>(`/representations${qs ? `?${qs}` : ''}`, options);
  },

  async approve(id: string, body: ApproveRepresentationRequest): Promise<RepresentationSummary> {
    await asegurarCsrf();
    return apiFetch<RepresentationSummary>(`/representations/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body,
      csrf: true,
    });
  },

  async reject(id: string, body: RejectRepresentationRequest): Promise<RepresentationSummary> {
    await asegurarCsrf();
    return apiFetch<RepresentationSummary>(`/representations/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body,
      csrf: true,
    });
  },

  async revoke(id: string, reason?: string): Promise<RepresentationSummary> {
    await asegurarCsrf();
    return apiFetch<RepresentationSummary>(`/representations/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      ...(reason ? { body: { reason } } : {}),
      csrf: true,
    });
  },
};
