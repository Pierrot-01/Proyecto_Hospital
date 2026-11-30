import type {
  IdentityVerificationFiles,
  IdentityVerificationItem,
  MyIdentityVerification,
  RegisterPatientAtDeskRequest,
  RegisterPatientAtDeskResponse,
  SelfRegisterRequest,
} from '@hhrh/contracts';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

const conSignal = (signal?: AbortSignal) => (signal ? { signal } : {});

/** Spec 008 · registro de pacientes y verificación de identidad por niveles. */
export const onboardingApi = {
  async autorregistro(body: SelfRegisterRequest): Promise<{ message: string }> {
    await asegurarCsrf();
    return apiFetch<{ message: string }>('/auth/register', { method: 'POST', body });
  },

  async registrarEnVentanilla(
    body: RegisterPatientAtDeskRequest,
  ): Promise<RegisterPatientAtDeskResponse> {
    await asegurarCsrf();
    return apiFetch<RegisterPatientAtDeskResponse>('/admission/patients', { method: 'POST', body });
  },

  miVerificacion(signal?: AbortSignal): Promise<MyIdentityVerification> {
    return apiFetch<MyIdentityVerification>('/identity-verification/me', conSignal(signal));
  },

  async solicitarVerificacion(fotos: {
    documentFront: File;
    documentBack: File;
    selfie: File;
  }): Promise<MyIdentityVerification> {
    await asegurarCsrf();
    const datos = new FormData();
    datos.append('documentFront', fotos.documentFront);
    datos.append('documentBack', fotos.documentBack);
    datos.append('selfie', fotos.selfie);
    return apiFetch<MyIdentityVerification>('/identity-verification', { method: 'POST', body: datos });
  },

  pendientes(signal?: AbortSignal): Promise<IdentityVerificationItem[]> {
    return apiFetch<IdentityVerificationItem[]>('/identity-verification/pending', conSignal(signal));
  },

  archivos(id: string, signal?: AbortSignal): Promise<IdentityVerificationFiles> {
    return apiFetch<IdentityVerificationFiles>(`/identity-verification/${id}/files`, conSignal(signal));
  },

  async aprobar(id: string): Promise<void> {
    await asegurarCsrf();
    await apiFetch<void>(`/identity-verification/${id}/approve`, { method: 'POST' });
  },

  async rechazar(id: string, reason: string): Promise<void> {
    await asegurarCsrf();
    await apiFetch<void>(`/identity-verification/${id}/reject`, { method: 'POST', body: { reason } });
  },
};
