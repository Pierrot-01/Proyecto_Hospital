import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { Cita } from '../../../src/modules/appointments/domain/entities/cita';
import { ReservarCitaUseCase } from '../../../src/modules/appointments/application/use-cases/reservar-cita.usecase';
import type { AgendaTransaction, AgendaUnitOfWork } from '../../../src/modules/appointments/application/ports/agenda-unit-of-work.port';
import type { CitaRepository } from '../../../src/modules/appointments/application/ports/cita.repository';
import type { DisponibilidadRepository } from '../../../src/modules/appointments/application/ports/disponibilidad.repository';
import type { DistributedLockPort } from '../../../src/modules/appointments/application/ports/distributed-lock.port';
import type { AuditoriaServicePort } from '../../../src/modules/identity/application/ports/auditoria.service.port';
import { extraerHoraHospital } from '../../../src/modules/appointments/domain/services/hospital-time';

describe('ReservarCitaUseCase - Validación de Horarios y Turnos Múltiples (Hallazgo 6)', () => {
  let useCase: ReservarCitaUseCase;
  let unitOfWorkMock: AgendaUnitOfWork;
  let outboxRepoMock: { enqueue: ReturnType<typeof vi.fn> };
  let citaRepoMock: Partial<CitaRepository>;
  let disponibilidadRepoMock: Partial<DisponibilidadRepository>;
  let lockServiceMock: Partial<DistributedLockPort>;
  let auditServiceMock: Partial<AuditoriaServicePort>;

  const originalTZ = process.env['TZ'];
  // Fecha de referencia fija: martes 24 de noviembre de 2026 a las 07:00 America/Lima (12:00 UTC),
  // coherente con todos los escenarios programados para el miércoles 25 de noviembre de 2026.
  const FECHA_REFERENCIA = new Date('2026-11-24T12:00:00.000Z');

  afterEach(() => {
    vi.useRealTimers();
    if (originalTZ !== undefined) {
      process.env['TZ'] = originalTZ;
    } else {
      delete process.env['TZ'];
    }
  });

  // Miércoles 25 de noviembre de 2026 en Lima (UTC-5):
  // 08:30 Lima = 13:30 UTC
  // 15:00 Lima = 20:00 UTC
  // 13:30 Lima = 18:30 UTC (entre turnos)
  // 12:40 Lima = 17:40 UTC (último cupo válido de la mañana)
  // 12:50 Lima = 17:50 UTC (cupo desalineado o que desborda)
  const doctorId = 'doc-turnos-multiples-1';
  const specialtyId = 'spec-med-general-1';
  const patientId = 'pat-1';

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FECHA_REFERENCIA);

    citaRepoMock = {
      findActiveByDoctorAndSlot: vi.fn().mockResolvedValue(null),
      findActiveByPatientId: vi.fn().mockResolvedValue([]),
      getNextCodeSequence: vi.fn().mockResolvedValue('CIT-2026-000100'),
      save: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
    };

    disponibilidadRepoMock = {
      findDoctorById: vi.fn().mockResolvedValue({
        id: doctorId,
        userId: 'u-doc',
        fullName: 'Dra. María Elena',
        cmpNumber: 'CMP-54321',
        specialtyId,
        specialtyName: 'Medicina General',
      }),
      // El médico cuenta con 2 turnos el Miércoles (día 3):
      // Turno Mañana: 07:30 - 13:00 en Consultorio 101 (slots de 20 min)
      // Turno Tarde:  14:00 - 18:30 en Consultorio 205 (slots de 30 min)
      findSchedules: vi.fn().mockResolvedValue([
        {
          scheduleId: 'sched-manana-1',
          doctorId,
          doctorName: 'Dra. María Elena',
          cmpNumber: 'CMP-54321',
          specialtyId,
          specialtyName: 'Medicina General',
          dayOfWeek: 3, // Miércoles
          startTime: '07:30',
          endTime: '13:00',
          slotDurationMinutes: 20,
          consultorio: 'Consultorio 101 - Pabellón A',
        },
        {
          scheduleId: 'sched-tarde-1',
          doctorId,
          doctorName: 'Dra. María Elena',
          cmpNumber: 'CMP-54321',
          specialtyId,
          specialtyName: 'Medicina General',
          dayOfWeek: 3, // Miércoles
          startTime: '14:00',
          endTime: '18:30',
          slotDurationMinutes: 30,
          consultorio: 'Consultorio 205 - Pabellón B',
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

  it('permite reservar en el turno de la mañana y asigna el consultorio correspondiente', async () => {
    // 08:30 Lima = 13:30 UTC del 2026-11-25. 07:30 a 08:30 = 60 min (múltiplo de 20)
    const res = await useCase.execute({
      patientId,
      doctorId,
      specialtyId,
      dateTime: '2026-11-25T13:30:00.000Z',
      bookingChannel: 'WEB',
      actorUserId: 'u-patient',
      actorRoles: ['PACIENTE'],
      ipOrigin: '127.0.0.1',
    });

    expect(res.status).toBe('RESERVADA');
    expect(res.consultorio).toBe('Consultorio 101 - Pabellón A');
  });

  it('permite reservar en el turno de la tarde reconociendo el segundo turno del día y su consultorio', async () => {
    // 15:00 Lima = 20:00 UTC del 2026-11-25. 14:00 a 15:00 = 60 min (múltiplo de 30)
    const res = await useCase.execute({
      patientId,
      doctorId,
      specialtyId,
      dateTime: '2026-11-25T20:00:00.000Z',
      bookingChannel: 'WEB',
      actorUserId: 'u-patient',
      actorRoles: ['PACIENTE'],
      ipOrigin: '127.0.0.1',
    });

    expect(res.status).toBe('RESERVADA');
    expect(res.consultorio).toBe('Consultorio 205 - Pabellón B');
  });

  it('rechaza la reserva si el cupo cae en el intervalo entre turnos (13:30 Lima)', async () => {
    // 13:30 Lima = 18:30 UTC del 2026-11-25
    await expect(
      useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-25T18:30:00.000Z',
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('se encuentra fuera del turno programado del médico');
  });

  it('rechaza la reserva antes del primer turno y después del último turno', async () => {
    // 06:30 Lima = 11:30 UTC
    await expect(
      useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-25T11:30:00.000Z',
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('se encuentra fuera del turno programado del médico');

    // 19:00 Lima = 00:00 UTC del día siguiente
    await expect(
      useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-26T00:00:00.000Z', // 19:00 Lima del miércoles 25
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('se encuentra fuera del turno programado del médico');
  });

  it('valida que el cupo coincida con el intervalo exacto (slotDurationMinutes) del turno', async () => {
    // Turno mañana empieza 07:30 con slots de 20 min (07:30, 07:50, 08:10, 08:30)
    // 08:15 Lima (13:15 UTC) no es múltiplo de 20 desde 07:30 (45 min offset)
    await expect(
      useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-25T13:15:00.000Z',
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('no coincide con un intervalo de cita válido (20 min)');

    // Turno tarde empieza 14:00 con slots de 30 min (14:00, 14:30, 15:00)
    // 14:20 Lima (19:20 UTC) no es múltiplo de 30
    await expect(
      useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-25T19:20:00.000Z',
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('no coincide con un intervalo de cita válido (30 min)');
  });

  it('permite el último cupo exacto y rechaza un cupo que sobrepase el fin de turno', async () => {
    // Turno mañana termina a las 13:00 con duración 20 min.
    // Slots: 07:30, ..., 12:10, 12:30 (termina 12:50 <= 13:00).
    // Último cupo válido que cabe dentro del turno: 12:30 Lima (17:30 UTC)
    const res = await useCase.execute({
      patientId,
      doctorId,
      specialtyId,
      dateTime: '2026-11-25T17:30:00.000Z',
      bookingChannel: 'WEB',
      actorUserId: 'u-patient',
      actorRoles: ['PACIENTE'],
      ipOrigin: '127.0.0.1',
    });
    expect(res.status).toBe('RESERVADA');

    // Slot 12:50 Lima (17:50 UTC) inicia en múltiplo de 20 (450 + 320 = 770 min),
    // pero 12:50 + 20 min = 13:10 > 13:00 (sobrepasa el fin del turno).
    await expect(
      useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-25T17:50:00.000Z',
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('La cita supera el fin del turno programado (13:00)');
  });

  it('opera de forma idéntica e independiente del timezone del servidor (process.env.TZ)', async () => {
    const timezones = ['UTC', 'America/New_York', 'Asia/Tokyo', 'Europe/London'];

    for (const tz of timezones) {
      process.env['TZ'] = tz;

      // 15:00 Lima (20:00 UTC) del miércoles 25
      const info = extraerHoraHospital(new Date('2026-11-25T20:00:00.000Z'));
      expect(info.diaSemanaIso).toBe(3);
      expect(info.horaMinuto).toBe('15:00');
      expect(info.fechaIso).toBe('2026-11-25');

      const res = await useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-25T20:00:00.000Z',
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      });

      expect(res.consultorio).toBe('Consultorio 205 - Pabellón B');
    }
  });

  describe('Validación estricta de segundos, milisegundos y equivalencia de offsets ISO (Auditoría)', () => {
    it('acepta un cupo exacto con segundos y milisegundos en cero', async () => {
      const res = await useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: '2026-11-25T13:30:00.000Z',
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      });
      expect(res.status).toBe('RESERVADA');
      expect(citaRepoMock.save).toHaveBeenCalledOnce();
    });

    it('rechaza con 422 el mismo minuto cuando se envían 30 segundos sin redondear silenciosamente', async () => {
      await expect(
        useCase.execute({
          patientId: 'patient-2',
          doctorId,
          specialtyId,
          dateTime: '2026-11-25T13:30:30.000Z',
          bookingChannel: 'WEB',
          actorUserId: 'u-patient-2',
          actorRoles: ['PACIENTE'],
          ipOrigin: '127.0.0.1',
        }),
      ).rejects.toThrow('segundos y milisegundos deben ser cero');

      // Garantizar que la variación de segundos no generó reserva en base de datos
      expect(citaRepoMock.save).not.toHaveBeenCalled();
    });

    it('rechaza con 422 el mismo minuto cuando se envía 1 milisegundo', async () => {
      await expect(
        useCase.execute({
          patientId: 'patient-3',
          doctorId,
          specialtyId,
          dateTime: '2026-11-25T13:30:00.001Z',
          bookingChannel: 'WEB',
          actorUserId: 'u-patient-3',
          actorRoles: ['PACIENTE'],
          ipOrigin: '127.0.0.1',
        }),
      ).rejects.toThrow('segundos y milisegundos deben ser cero');

      expect(citaRepoMock.save).not.toHaveBeenCalled();
    });

    it('reconoce instantes equivalentes expresados con diferentes offsets como el mismo cupo y candado', async () => {
      // 08:30 Lima (UTC-5) expresado en UTC ('Z') vs expresado con offset '-05:00'
      const isoUtc = '2026-11-25T13:30:00.000Z';
      const isoOffsetLima = '2026-11-25T08:30:00.000-05:00';

      const timeUtc = new Date(isoUtc).getTime();
      const timeLima = new Date(isoOffsetLima).getTime();
      expect(timeUtc).toBe(timeLima);

      // Ejecutar con isoUtc
      await useCase.execute({
        patientId,
        doctorId,
        specialtyId,
        dateTime: isoUtc,
        bookingChannel: 'WEB',
        actorUserId: 'u-patient',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      });

      const lockKeyEsperada = `lock:appointment:doctor:${doctorId}:slot:${timeUtc}`;
      expect(lockServiceMock.acquire).toHaveBeenCalledWith(lockKeyEsperada, 5000);

      // Si otro paciente solicita el mismo instante con isoOffsetLima y ya existe en base de datos:
      citaRepoMock.findActiveByDoctorAndSlot = vi.fn().mockResolvedValue(
        new Cita({
          id: 'c-existente',
          codigo: 'CIT-2026-000100',
          pacienteId: patientId,
          medicoId: doctorId,
          especialidadId: specialtyId,
          fechaHora: new Date(isoUtc),
          estado: 'RESERVADA',
          consultorio: 'Consultorio 101 - Pabellón A',
          canalReserva: 'WEB',
          reservadoPorUsuarioId: 'u-patient',
          creadoEn: new Date(),
          actualizadoEn: new Date(),
        }),
      );

      await expect(
        useCase.execute({
          patientId: 'patient-otro',
          doctorId,
          specialtyId,
          dateTime: isoOffsetLima,
          bookingChannel: 'WEB',
          actorUserId: 'u-patient-otro',
          actorRoles: ['PACIENTE'],
          ipOrigin: '127.0.0.1',
        }),
      ).rejects.toThrow('El cupo médico seleccionado ya no se encuentra disponible.');
    });

    it('conserva la regla de producción que rechaza reservas en el pasado respecto al reloj de referencia', async () => {
      // Miércoles 18 de noviembre de 2026 a las 08:30 Lima (13:30 UTC) es anterior a FECHA_REFERENCIA (2026-11-24T12:00:00.000Z)
      await expect(
        useCase.execute({
          patientId,
          doctorId,
          specialtyId,
          dateTime: '2026-11-18T13:30:00.000Z',
          bookingChannel: 'WEB',
          actorUserId: 'u-patient',
          actorRoles: ['PACIENTE'],
          ipOrigin: '127.0.0.1',
        }),
      ).rejects.toThrow('No se pueden reservar citas en fechas u horas pasadas.');

      expect(citaRepoMock.save).not.toHaveBeenCalled();
    });
  });
});
