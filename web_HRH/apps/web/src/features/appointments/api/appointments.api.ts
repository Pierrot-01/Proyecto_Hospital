import type {
  AppointmentTicket,
  AvailabilityResponse,
  BookAppointmentInput,
  CancelAppointmentInput,
  PaginatedAppointmentsResponse,
  SpecialtyResponse,
} from '@hhrh/contracts';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

export const appointmentsApi = {
  /** Especialidades activas del hospital (endpoint público de solo lectura). */
  listSpecialties(signal?: AbortSignal): Promise<SpecialtyResponse[]> {
    return apiFetch<SpecialtyResponse[]>('/specialties', signal ? { signal } : {});
  },

  getAvailability(
    params: {
      specialtyId?: string | undefined;
      doctorId?: string | undefined;
      dateFrom?: string | undefined;
      dateTo?: string | undefined;
    },
    signal?: AbortSignal,
  ): Promise<AvailabilityResponse> {
    const query = new URLSearchParams();
    if (params.specialtyId) query.set('specialtyId', params.specialtyId);
    if (params.doctorId) query.set('doctorId', params.doctorId);
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);

    const qs = query.toString();
    const path = qs ? `/availability?${qs}` : '/availability';
    const options = signal ? { signal } : {};
    return apiFetch<AvailabilityResponse>(path, options);
  },

  async book(payload: BookAppointmentInput): Promise<{ id: string; code: string; status: string; dateTime: string }> {
    await asegurarCsrf();
    return apiFetch<{ id: string; code: string; status: string; dateTime: string }>('/appointments', {
      method: 'POST',
      body: payload,
      csrf: true,
    });
  },

  list(
    params: {
      patientId?: string;
      status?: string;
      page?: number;
      pageSize?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<PaginatedAppointmentsResponse> {
    const query = new URLSearchParams();
    if (params.patientId) query.set('patientId', params.patientId);
    if (params.status) query.set('status', params.status);
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));

    const qs = query.toString();
    const path = qs ? `/appointments?${qs}` : '/appointments';
    const options = signal ? { signal } : {};
    return apiFetch<PaginatedAppointmentsResponse>(path, options);
  },

  async cancel(
    appointmentId: string,
    payload: CancelAppointmentInput,
  ): Promise<{ id: string; code: string; status: string; cancelledAt: string }> {
    await asegurarCsrf();
    return apiFetch<{ id: string; code: string; status: string; cancelledAt: string }>(
      `/appointments/${appointmentId}/cancel`,
      {
        method: 'POST',
        body: payload,
        csrf: true,
      },
    );
  },

  getTicket(appointmentId: string, signal?: AbortSignal): Promise<AppointmentTicket> {
    const options = signal ? { signal } : {};
    return apiFetch<AppointmentTicket>(`/appointments/${appointmentId}/ticket`, options);
  },
};
