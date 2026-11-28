import {
  BlockScheduleResponseSchema,
  BlockScheduleSchema,
  ConfigureScheduleSchema,
  CreateSpecialtySchema,
  DoctorResponseSchema,
  RegisterDoctorSchema,
  ScheduleResponseSchema,
  SpecialtyResponseSchema,
  UpdateSpecialtySchema,
  type BlockScheduleInput,
  type BlockScheduleResponse,
  type ConfigureScheduleInput,
  type CreateSpecialtyInput,
  type DoctorResponse,
  type RegisterDoctorInput,
  type ScheduleResponse,
  type SpecialtyResponse,
  type UpdateSpecialtyInput,
} from '@hhrh/contracts';
import { z } from 'zod';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

export const schedulesApi = {
  async listSpecialties(includeInactive = true, signal?: AbortSignal): Promise<SpecialtyResponse[]> {
    const data = await apiFetch<unknown>(
      `/specialties?includeInactive=${String(includeInactive)}`,
      signal ? { signal } : {},
    );
    return z.array(SpecialtyResponseSchema).parse(data);
  },

  async createSpecialty(body: CreateSpecialtyInput): Promise<SpecialtyResponse> {
    const parsed = CreateSpecialtySchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>('/admin/specialties', {
      method: 'POST',
      body: parsed,
      csrf: true,
    });
    return SpecialtyResponseSchema.parse(data);
  },

  async updateSpecialty(id: string, body: UpdateSpecialtyInput): Promise<SpecialtyResponse> {
    const parsed = UpdateSpecialtySchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>(`/admin/specialties/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: parsed,
      csrf: true,
    });
    return SpecialtyResponseSchema.parse(data);
  },

  async listDoctors(includeInactive = true, signal?: AbortSignal): Promise<DoctorResponse[]> {
    const data = await apiFetch<unknown>(
      `/doctors?includeInactive=${String(includeInactive)}`,
      signal ? { signal } : {},
    );
    return z.array(DoctorResponseSchema).parse(data);
  },

  async registerDoctor(body: RegisterDoctorInput): Promise<DoctorResponse> {
    const parsed = RegisterDoctorSchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>('/admin/doctors', {
      method: 'POST',
      body: parsed,
      csrf: true,
    });
    return DoctorResponseSchema.parse(data);
  },

  async listSchedules(signal?: AbortSignal): Promise<ScheduleResponse[]> {
    const data = await apiFetch<unknown>('/admin/schedules', signal ? { signal } : {});
    return z.array(ScheduleResponseSchema).parse(data);
  },

  async createSchedule(body: ConfigureScheduleInput): Promise<ScheduleResponse> {
    const parsed = ConfigureScheduleSchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>('/admin/schedules', {
      method: 'POST',
      body: parsed,
      csrf: true,
    });
    return ScheduleResponseSchema.parse(data);
  },

  async blockSchedule(body: BlockScheduleInput): Promise<BlockScheduleResponse> {
    const parsed = BlockScheduleSchema.parse(body);
    await asegurarCsrf();
    const data = await apiFetch<unknown>('/admin/schedules/block', {
      method: 'POST',
      body: parsed,
      csrf: true,
    });
    return BlockScheduleResponseSchema.parse(data);
  },

  async unblockSchedule(doctorId: string, date: string): Promise<{ message?: string }> {
    await asegurarCsrf();
    return apiFetch<{ message?: string }>('/admin/schedules/unblock', {
      method: 'POST',
      body: { doctorId, date },
      csrf: true,
    });
  },
};
