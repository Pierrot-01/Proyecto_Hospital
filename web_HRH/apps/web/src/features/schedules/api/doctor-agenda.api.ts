import {
  ConfigureMyScheduleSchema,
  MyDoctorProfileSchema,
  ScheduleResponseSchema,
  type ConfigureMyScheduleInput,
  type MyDoctorProfile,
  type ScheduleResponse,
} from '@hhrh/contracts';
import { z } from 'zod';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

/** Agenda propia del médico autenticado (el servidor toma el médico de la sesión). */
export const doctorAgendaApi = {
  async perfil(signal?: AbortSignal): Promise<MyDoctorProfile> {
    return MyDoctorProfileSchema.parse(await apiFetch<unknown>('/doctor/me', signal ? { signal } : {}));
  },

  async horarios(signal?: AbortSignal): Promise<ScheduleResponse[]> {
    const data = await apiFetch<unknown>('/doctor/me/schedules', signal ? { signal } : {});
    return z.array(ScheduleResponseSchema).parse(data);
  },

  async agregar(body: ConfigureMyScheduleInput): Promise<ScheduleResponse> {
    const parsed = ConfigureMyScheduleSchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>('/doctor/me/schedules', { method: 'POST', body: parsed, csrf: true });
    return ScheduleResponseSchema.parse(data);
  },

  async quitar(id: string): Promise<void> {
    await asegurarCsrf();
    await apiFetch<void>(`/doctor/me/schedules/${encodeURIComponent(id)}`, { method: 'DELETE', csrf: true });
  },
};
