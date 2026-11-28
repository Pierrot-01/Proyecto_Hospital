import {
  AssignRolesRequestSchema,
  CreateUserRequestSchema,
  UpdateUserRequestSchema,
  UserListResponseSchema,
  UserSummarySchema,
  type AssignRolesRequest,
  type CreateUserRequest,
  type RoleCode,
  type UpdateUserRequest,
  type UserListResponse,
  type UserStatus,
  type UserSummary,
} from '@hhrh/contracts';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

export interface ListUsersParams {
  page?: number | undefined;
  pageSize?: number | undefined;
  status?: UserStatus | undefined;
  role?: RoleCode | undefined;
  q?: string | undefined;
}

export const usersApi = {
  async list(params: ListUsersParams = {}, signal?: AbortSignal): Promise<UserListResponse> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    if (params.status) query.set('status', params.status);
    if (params.role) query.set('role', params.role);
    if (params.q?.trim()) query.set('q', params.q.trim());

    const qs = query.toString();
    const data = await apiFetch<unknown>(`/users${qs ? `?${qs}` : ''}`, signal ? { signal } : {});
    return UserListResponseSchema.parse(data);
  },

  async create(body: CreateUserRequest): Promise<UserSummary> {
    const parsed = CreateUserRequestSchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>('/users', {
      method: 'POST',
      body: parsed,
      csrf: true,
    });
    return UserSummarySchema.parse(data);
  },

  async update(id: string, body: UpdateUserRequest): Promise<UserSummary> {
    const parsed = UpdateUserRequestSchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: parsed,
      csrf: true,
    });
    return UserSummarySchema.parse(data);
  },

  async assignRoles(id: string, body: AssignRolesRequest): Promise<UserSummary> {
    const parsed = AssignRolesRequestSchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>(`/users/${encodeURIComponent(id)}/roles`, {
      method: 'PUT',
      body: parsed,
      csrf: true,
    });
    return UserSummarySchema.parse(data);
  },

  async unlock(id: string): Promise<void> {
    await asegurarCsrf();
    await apiFetch<void>(`/users/${encodeURIComponent(id)}/unlock`, {
      method: 'POST',
      csrf: true,
    });
  },

  async revokeSessions(id: string): Promise<{ status: string; revokedCount: number }> {
    await asegurarCsrf();
    return apiFetch<{ status: string; revokedCount: number }>(
      `/users/${encodeURIComponent(id)}/revoke-sessions`,
      {
        method: 'POST',
        csrf: true,
      },
    );
  },
};
