import type {
  ChangePasswordRequest,
  CsrfResponse,
  ForgotPasswordRequest,
  LoginRequest,
  LoginResponse,
  MeResponse,
  ResetPasswordRequest,
  SessionListResponse,
} from '@hhrh/contracts';
import { apiFetch, getCsrfToken, setCsrfToken } from '../../../shared/lib/http-client';

function conSignal(signal: AbortSignal | undefined): { signal?: AbortSignal } {
  return signal === undefined ? {} : { signal };
}

export const authApi = {
  async csrf(signal?: AbortSignal): Promise<CsrfResponse> {
    const respuesta = await apiFetch<CsrfResponse>('/auth/csrf', conSignal(signal));
    setCsrfToken(respuesta.csrfToken);
    return respuesta;
  },

  async login(body: LoginRequest): Promise<LoginResponse> {
    const res = await apiFetch<LoginResponse>('/auth/login', {
      method: 'POST',
      body,
      skipSessionEvent: true,
    });
    // La sesión cambió: invalidar CSRF en memoria para que el siguiente POST emita uno ligado al nuevo sessionId.
    setCsrfToken(null);
    return res;
  },

  async logout(): Promise<void> {
    try {
      await asegurarCsrf();
      await apiFetch<void>('/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken(null);
    }
  },

  me(signal?: AbortSignal): Promise<MeResponse> {
    return apiFetch<MeResponse>('/auth/me', conSignal(signal));
  },

  forgotPassword(body: ForgotPasswordRequest): Promise<void> {
    return apiFetch<void>('/auth/password/forgot', {
      method: 'POST',
      body,
      skipSessionEvent: true,
    });
  },

  resetPassword(body: ResetPasswordRequest): Promise<void> {
    return apiFetch<void>('/auth/password/reset', {
      method: 'POST',
      body,
      skipSessionEvent: true,
    });
  },

  changePassword(body: ChangePasswordRequest): Promise<void> {
    return apiFetch<void>('/auth/password/change', { method: 'POST', body });
  },

  sessions(signal?: AbortSignal): Promise<SessionListResponse> {
    return apiFetch<SessionListResponse>('/auth/sessions', conSignal(signal));
  },

  revokeSession(sessionId: string): Promise<void> {
    return apiFetch<void>(`/auth/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
  },
};

/**
 * Garantiza un token CSRF en memoria antes de una operación no segura.
 * El token nunca se persiste en `localStorage` ni `sessionStorage`.
 */
export async function asegurarCsrf(): Promise<void> {
  if (getCsrfToken() === null) {
    await authApi.csrf();
  }
}
