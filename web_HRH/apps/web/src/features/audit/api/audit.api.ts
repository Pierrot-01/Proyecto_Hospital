import type { AuditEventListResponse } from '@hhrh/contracts';
import { apiFetch } from '../../../shared/lib/http-client';

export interface AuditQueryOptions {
  page?: number | undefined;
  pageSize?: number | undefined;
  from?: string | undefined;
  to?: string | undefined;
  eventType?: string | undefined;
  result?: string | undefined;
}

export const auditApi = {
  listEvents(
    options: AuditQueryOptions = {},
    signal?: AbortSignal,
  ): Promise<AuditEventListResponse> {
    const params = new URLSearchParams();
    if (options.page) params.set('page', String(options.page));
    if (options.pageSize) params.set('pageSize', String(options.pageSize));
    if (options.from) params.set('from', options.from);
    if (options.to) params.set('to', options.to);
    if (options.eventType) params.set('eventType', options.eventType);
    if (options.result) params.set('result', options.result);

    const query = params.toString();
    const path = `/audit/events${query ? `?${query}` : ''}`;
    const fetchOptions = signal ? { signal } : {};
    return apiFetch<AuditEventListResponse>(path, fetchOptions);
  },
};
