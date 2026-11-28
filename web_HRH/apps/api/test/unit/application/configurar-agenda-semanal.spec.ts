import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigurarAgendaSemanalUseCase } from '../../../src/modules/appointments/application/use-cases/configurar-agenda-semanal.usecase';
import type {
  DisponibilidadRepository,
  DoctorData,
  DoctorScheduleData,
} from '../../../src/modules/appointments/application/ports/disponibilidad.repository';

describe('ConfigurarAgendaSemanalUseCase', () => {
  let useCase: ConfigurarAgendaSemanalUseCase;
  let schedulesDb: DoctorScheduleData[];
  let doctorsMap: Map<string, DoctorData>;
  const auditMock = { append: vi.fn().mockResolvedValue(undefined) };

  const doctorMock: DoctorData = {
    id: 'doc-uuid-1',
    userId: 'user-med-1',
    fullName: 'Dr. Jhony Mendoza',
    cmpNumber: 'CMP-45812',
    specialtyId: 'spec-uuid-1',
    specialtyName: 'Cardiología',
    active: true,
  };

  const fakeRepo: Partial<DisponibilidadRepository> = {
    async findDoctorById(id: string) {
      return doctorsMap.get(id) ?? null;
    },
    async findAllSchedules() {
      return [...schedulesDb];
    },
    async createSchedule(data) {
      const doc = doctorsMap.get(data.doctorId) ?? doctorMock;
      schedulesDb.push({
        scheduleId: data.id,
        doctorId: data.doctorId,
        doctorName: doc.fullName,
        cmpNumber: doc.cmpNumber,
        specialtyId: doc.specialtyId,
        specialtyName: doc.specialtyName,
        dayOfWeek: data.dayOfWeek,
        startTime: data.startTime,
        endTime: data.endTime,
        slotDurationMinutes: data.slotDurationMinutes,
        consultorio: data.consultorio,
      });
    },
  };

  beforeEach(() => {
    schedulesDb = [];
    doctorsMap = new Map();
    doctorsMap.set(doctorMock.id, doctorMock);
    vi.clearAllMocks();
    useCase = new ConfigurarAgendaSemanalUseCase(
      fakeRepo as DisponibilidadRepository,
      auditMock,
    );
  });

  it('debe configurar un turno semanal válido sin colisiones', async () => {
    const res = await useCase.ejecutar(
      {
        doctorId: 'doc-uuid-1',
        dayOfWeek: 1, // Lunes
        startTime: '08:00',
        endTime: '12:00',
        slotDurationMinutes: 20,
        consultorio: 'Consultorio 104',
      },
      'admin-uuid-1',
    );

    expect(res.id).toBeDefined();
    expect(res.doctorId).toBe('doc-uuid-1');
    expect(res.consultorio).toBe('Consultorio 104');
    expect(schedulesDb.length).toBe(1);
    expect(auditMock.append).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEvento: 'SCHEDULE_CREATED',
      }),
    );
  });

  it('debe rechazar configuración con solapamiento de horario para el mismo médico (409 Conflict)', async () => {
    await useCase.ejecutar(
      {
        doctorId: 'doc-uuid-1',
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '12:00',
        slotDurationMinutes: 20,
        consultorio: 'Consultorio 104',
      },
      'admin-uuid-1',
    );

    await expect(
      useCase.ejecutar(
        {
          doctorId: 'doc-uuid-1',
          dayOfWeek: 1,
          startTime: '10:00',
          endTime: '14:00',
          slotDurationMinutes: 20,
          consultorio: 'Consultorio 105',
        },
        'admin-uuid-1',
      ),
    ).rejects.toThrow('El médico ya cuenta con un turno programado');
  });

  it('debe rechazar asignación del mismo consultorio físico a otro médico a la misma hora (409 Conflict)', async () => {
    await useCase.ejecutar(
      {
        doctorId: 'doc-uuid-1',
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '12:00',
        slotDurationMinutes: 20,
        consultorio: 'Consultorio 104',
      },
      'admin-uuid-1',
    );

    // Agregamos otro médico
    doctorsMap.set('doc-uuid-2', {
      id: 'doc-uuid-2',
      userId: 'user-med-2',
      fullName: 'Dr. Roberto Carlos',
      cmpNumber: 'CMP-99887',
      specialtyId: 'spec-uuid-1',
      specialtyName: 'Cardiología',
      active: true,
    });

    await expect(
      useCase.ejecutar(
        {
          doctorId: 'doc-uuid-2',
          dayOfWeek: 1,
          startTime: '09:00',
          endTime: '11:00',
          slotDurationMinutes: 20,
          consultorio: 'Consultorio 104', // Mismo consultorio
        },
        'admin-uuid-1',
      ),
    ).rejects.toThrow('ya se encuentra asignado a otro médico');
  });

  it('debe rechazar rango horario no divisible por la duración del cupo (422 Unprocessable Entity)', async () => {
    await expect(
      useCase.ejecutar(
        {
          doctorId: 'doc-uuid-1',
          dayOfWeek: 1,
          startTime: '08:00',
          endTime: '09:00',
          slotDurationMinutes: 45, // 60 min no es divisible por 45
          consultorio: 'Consultorio 104',
        },
        'admin-uuid-1',
      ),
    ).rejects.toThrow('debe ser divisible exactamente por la duración del cupo');
  });
});
