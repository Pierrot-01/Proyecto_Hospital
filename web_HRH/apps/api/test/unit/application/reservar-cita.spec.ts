import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppException } from '../../../src/shared/http/app.exception';
import { ReservarCitaUseCase } from '../../../src/modules/appointments/application/use-cases/reservar-cita.usecase';
import type { AgendaTransaction, AgendaUnitOfWork } from '../../../src/modules/appointments/application/ports/agenda-unit-of-work.port';
import type { CitaRepository } from '../../../src/modules/appointments/application/ports/cita.repository';
import type { DisponibilidadRepository } from '../../../src/modules/appointments/application/ports/disponibilidad.repository';
import type { DistributedLockPort } from '../../../src/modules/appointments/application/ports/distributed-lock.port';
import type { AuditoriaServicePort } from '../../../src/modules/identity/application/ports/auditoria.service.port';
import { Cita } from '../../../src/modules/appointments/domain/entities/cita';
import { extraerHoraHospital } from '../../../src/modules/appointments/domain/services/hospital-time';

describe('ReservarCitaUseCase (A04 & A05)', () => {
  let useCase: ReservarCitaUseCase;
  let unitOfWorkMock: AgendaUnitOfWork;
  let citaRepoMock: Partial<CitaRepository>;
  let disponibilidadRepoMock: Partial<DisponibilidadRepository>;
  let lockServiceMock: Partial<DistributedLockPort>;
  let auditServiceMock: Partial<AuditoriaServicePort>;
  let outboxRepoMock: { enqueue: ReturnType<typeof vi.fn> };

  const fechaFutura = new Date(Date.now() + 48 * 3600 * 1000);
  fechaFutura.setUTCHours(14, 0, 0, 0); // 14:00 UTC = 09:00 America/Lima

  const baseInput = {
    patientId: 'patient-uuid-1',
    doctorId: 'doctor-uuid-1',
    specialtyId: 'specialty-uuid-1',
    dateTime: fechaFutura.toISOString(),
    bookingChannel: 'WEB' as const,
    actorUserId: 'user-uuid-1',
    actorRoles: ['PACIENTE'],
    ipOrigin: '127.0.0.1',
  };

  beforeEach(() => {
    citaRepoMock = {
      findActiveByDoctorAndSlot: vi.fn().mockResolvedValue(null),
      findActiveByPatientId: vi.fn().mockResolvedValue([]),
      getNextCodeSequence: vi.fn().mockResolvedValue('CIT-2026-000001'),
      save: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
    };

    disponibilidadRepoMock = {
      findDoctorById: vi.fn().mockResolvedValue({
        id: 'doctor-uuid-1',
        userId: 'u1',
        fullName: 'Dr. Roberto Mendoza',
        cmpNumber: 'CMP-12345',
        specialtyId: 'specialty-uuid-1',
        specialtyName: 'Cardiología',
      }),
      findSchedules: vi.fn().mockResolvedValue([
        {
          scheduleId: 's1',
          doctorId: 'doctor-uuid-1',
          doctorName: 'Dr. Roberto Mendoza',
          cmpNumber: 'CMP-12345',
          specialtyId: 'specialty-uuid-1',
          specialtyName: 'Cardiología',
          dayOfWeek: extraerHoraHospital(new Date(baseInput.dateTime)).diaSemanaIso,
          startTime: '08:00',
          endTime: '13:00',
          slotDurationMinutes: 20,
          consultorio: 'Consultorio 201 - Cardiología',
        },
      ]),
      isDoctorBlockedOnDate: vi.fn().mockResolvedValue(false),
    };

    lockServiceMock = {
      acquire: vi.fn().mockResolvedValue({
        key: 'lock-key',
        token: 'token-123',
        release: vi.fn().mockResolvedValue(undefined),
      }),
    };

    auditServiceMock = {
      append: vi.fn().mockResolvedValue(undefined),
    };

    outboxRepoMock = {
      enqueue: vi.fn().mockResolvedValue(undefined),
    };

    unitOfWorkMock = {
      async execute<T>(_docId: string, op: (tx: AgendaTransaction) => Promise<T>): Promise<T> {
        return op({
          disponibilidad: disponibilidadRepoMock as DisponibilidadRepository,
          citas: citaRepoMock as CitaRepository,
          outbox: outboxRepoMock,
          auditoria: auditServiceMock as AuditoriaServicePort,
        });
      },
    };

    useCase = new ReservarCitaUseCase(
      unitOfWorkMock,
      lockServiceMock as DistributedLockPort,
    );
  });

  it('reserva exitosamente un cupo médico disponible dentro del turno programado', async () => {
    const resultado = await useCase.execute(baseInput);

    expect(resultado).toBeDefined();
    expect(resultado.code).toBe('CIT-2026-000001');
    expect(resultado.status).toBe('RESERVADA');
    expect(resultado.consultorio).toBe('Consultorio 201 - Cardiología');
    expect(lockServiceMock.acquire).toHaveBeenCalledOnce();
    expect(citaRepoMock.save).toHaveBeenCalledOnce();
    expect(auditServiceMock.append).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEvento: 'APPOINTMENT_BOOKED',
        resultado: 'SUCCESS',
      }),
    );
  });

  it('rechaza la reserva con error 409 Conflict si no se puede adquirir el candado Redlock por concurrencia', async () => {
    lockServiceMock.acquire = vi.fn().mockResolvedValue(null); // simula colisión

    await expect(useCase.execute(baseInput)).rejects.toThrow(AppException);
    expect(citaRepoMock.save).not.toHaveBeenCalled();
  });

  it('rechaza la reserva si el médico no tiene turnos programados para el día solicitado (A04)', async () => {
    disponibilidadRepoMock.findSchedules = vi.fn().mockResolvedValue([]); // sin turnos

    await expect(useCase.execute(baseInput)).rejects.toThrow(
      'El profesional médico no cuenta con turnos de atención programados',
    );
    expect(citaRepoMock.save).not.toHaveBeenCalled();
  });

  it('rechaza la reserva si la hora seleccionada está fuera del turno del médico (A04)', async () => {
    const fechaFueraDeTurno = new Date(baseInput.dateTime);
    fechaFueraDeTurno.setUTCHours(21, 0, 0, 0); // 21:00 UTC = 16:00 America/Lima (el turno termina a las 13:00)

    await expect(
      useCase.execute({
        ...baseInput,
        dateTime: fechaFueraDeTurno.toISOString(),
      }),
    ).rejects.toThrow('se encuentra fuera del turno programado del médico');
    expect(citaRepoMock.save).not.toHaveBeenCalled();
  });

  it('no invoca delete compensatorio manual si la auditoría falla (la transacción atómica gestiona el rollback) (T046)', async () => {
    auditServiceMock.append = vi.fn().mockRejectedValue(new Error('Fallo crítico en Postgres audit_events'));

    await expect(useCase.execute(baseInput)).rejects.toThrow('Fallo crítico en Postgres audit_events');
    expect(citaRepoMock.save).toHaveBeenCalledOnce();
  });

  it('rechaza la reserva si el cupo ya fue ocupado en base de datos', async () => {
    citaRepoMock.findActiveByDoctorAndSlot = vi.fn().mockResolvedValue(
      new Cita({
        id: 'c-existente',
        codigo: 'CIT-2026-000099',
        pacienteId: 'otro-paciente',
        medicoId: baseInput.doctorId,
        especialidadId: baseInput.specialtyId,
        fechaHora: new Date(baseInput.dateTime),
        estado: 'RESERVADA',
        consultorio: 'Consultorio 201',
        canalReserva: 'WEB',
        reservadoPorUsuarioId: 'otro-usuario',
        creadoEn: new Date(),
        actualizadoEn: new Date(),
      }),
    );

    await expect(useCase.execute(baseInput)).rejects.toThrow(AppException);
    expect(citaRepoMock.save).not.toHaveBeenCalled();
  });

  it('rechaza la reserva si el paciente ya tiene otra cita en la misma especialidad ese día', async () => {
    citaRepoMock.findActiveByPatientId = vi.fn().mockResolvedValue([
      new Cita({
        id: 'c-mismo-dia',
        codigo: 'CIT-2026-000088',
        pacienteId: baseInput.patientId,
        medicoId: 'otro-medico',
        especialidadId: baseInput.specialtyId,
        fechaHora: new Date(baseInput.dateTime),
        estado: 'RESERVADA',
        consultorio: 'Consultorio 101',
        canalReserva: 'WEB',
        reservadoPorUsuarioId: baseInput.actorUserId,
        creadoEn: new Date(),
        actualizadoEn: new Date(),
      }),
    ]);

    await expect(useCase.execute(baseInput)).rejects.toThrow(AppException);
    expect(citaRepoMock.save).not.toHaveBeenCalled();
  });

  it('rechaza la reserva con 409 Conflict si la agenda del médico está bloqueada en esa fecha por fuerza mayor', async () => {
    disponibilidadRepoMock.isDoctorBlockedOnDate = vi.fn().mockResolvedValue(true);

    await expect(useCase.execute(baseInput)).rejects.toThrow(
      'se encuentra bloqueada por razones de fuerza mayor institucional',
    );
    expect(citaRepoMock.save).not.toHaveBeenCalled();
  });
});
