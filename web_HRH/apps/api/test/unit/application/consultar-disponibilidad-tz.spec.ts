import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HorarioMedico } from '../../../src/modules/appointments/domain/entities/horario-medico';
import {
  construirInstanteHospital,
  fechaIsoHospitalDe,
  rangoDiaHospital,
} from '../../../src/modules/appointments/domain/services/hospital-time';
import { ConsultarDisponibilidadUseCase } from '../../../src/modules/appointments/application/use-cases/consultar-disponibilidad.usecase';
import type {
  DisponibilidadRepository,
  DoctorScheduleData,
  ScheduleBlockData,
} from '../../../src/modules/appointments/application/ports/disponibilidad.repository';

function crearRepoMock(opciones: {
  schedules: DoctorScheduleData[];
  occupied?: Date[];
  blocks?: ScheduleBlockData[];
}): {
  repo: DisponibilidadRepository;
  findOccupiedSlots: ReturnType<typeof vi.fn>;
} {
  const findOccupiedSlots = vi.fn().mockResolvedValue(opciones.occupied ?? []);
  const repo = {
    findSchedules: vi.fn().mockResolvedValue(opciones.schedules),
    findOccupiedSlots,
    findActiveScheduleBlocks: vi
      .fn()
      .mockImplementation((_doctorId: string, dateFrom?: string, dateTo?: string) =>
        Promise.resolve(
          (opciones.blocks ?? []).filter(
            (b) => b.active && (!dateFrom || b.date >= dateFrom) && (!dateTo || b.date <= dateTo),
          ),
        ),
      ),
  } as unknown as DisponibilidadRepository;

  return { repo, findOccupiedSlots };
}

describe('Disponibilidad y generación de cupos invariantes a TZ (America/Lima)', () => {
  const turnoLunes: DoctorScheduleData = {
    scheduleId: '11111111-1111-4111-8111-111111111111',
    doctorId: '22222222-2222-4222-8222-222222222222',
    doctorName: 'Dra. Elena Cardióloga',
    cmpNumber: 'CMP-90123',
    specialtyId: '33333333-3333-4333-8333-333333333333',
    specialtyName: 'Cardiología',
    dayOfWeek: 1, // Lunes en America/Lima
    startTime: '08:00',
    endTime: '10:00',
    slotDurationMinutes: 30,
    consultorio: 'Consultorio 305',
  };

  const instantesEsperadosLunes30 = [
    '2026-11-30T13:00:00.000Z', // 08:00 America/Lima
    '2026-11-30T13:30:00.000Z', // 08:30 America/Lima
    '2026-11-30T14:00:00.000Z', // 09:00 America/Lima
    '2026-11-30T14:30:00.000Z', // 09:30 America/Lima
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    // Viernes 2026-11-27 10:00 America/Lima (15:00 UTC)
    vi.setSystemTime(new Date('2026-11-27T15:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('HorarioMedico produce los mismos instantes UTC (America/Lima) sin importar TZ del servidor', () => {
    const horario = new HorarioMedico({
      id: turnoLunes.scheduleId,
      medicoId: turnoLunes.doctorId,
      diaSemana: 1,
      horaInicio: '08:00',
      horaFin: '10:00',
      duracionMinutos: 30,
      consultorio: turnoLunes.consultorio,
      activo: true,
    });

    // Desde fecha calendario YYYY-MM-DD
    const cuposDesdeIso = horario.generarCuposParaFecha('2026-11-30');
    expect(cuposDesdeIso.map((d) => d.toISOString())).toEqual(instantesEsperadosLunes30);

    // Desde Date exacto correspondiente a lunes 2026-11-30 00:00 America/Lima (05:00 UTC)
    const cuposDesdeDate = horario.generarCuposParaFecha(new Date('2026-11-30T05:00:00.000Z'));
    expect(cuposDesdeDate.map((d) => d.toISOString())).toEqual(instantesEsperadosLunes30);

    // 2026-11-30T02:00:00.000Z es domingo 2026-11-29 21:00 en America/Lima -> NO debe generar cupos de lunes
    expect(horario.generarCuposParaFecha(new Date('2026-11-30T02:00:00.000Z'))).toEqual([]);

    // Auxiliares hospital-time
    expect(fechaIsoHospitalDe(new Date('2026-11-30T02:00:00.000Z'))).toBe('2026-11-29');
    expect(construirInstanteHospital('2026-11-30', '08:00').toISOString()).toBe(
      '2026-11-30T13:00:00.000Z',
    );
    const rango = rangoDiaHospital('2026-11-30');
    expect(rango.inicio.toISOString()).toBe('2026-11-30T05:00:00.000Z');
    expect(rango.fin.toISOString()).toBe('2026-12-01T04:59:59.999Z');
  });

  it('ConsultarDisponibilidadUseCase produce los mismos instantes y respeta reservas existentes en America/Lima', async () => {
    const ocupado = new Date('2026-11-30T13:30:00.000Z'); // 08:30 America/Lima
    const { repo, findOccupiedSlots } = crearRepoMock({
      schedules: [turnoLunes],
      occupied: [ocupado],
    });

    const useCase = new ConsultarDisponibilidadUseCase(repo);
    const res = await useCase.execute({
      doctorId: turnoLunes.doctorId,
      dateFrom: '2026-11-30',
      dateTo: '2026-11-30',
    });

    expect(findOccupiedSlots).toHaveBeenCalledWith(
      turnoLunes.doctorId,
      new Date('2026-11-30T05:00:00.000Z'),
      new Date('2026-12-01T04:59:59.999Z'),
    );
    expect(res.total).toBe(3);
    expect(res.slots.map((s) => s.dateTime)).toEqual([
      '2026-11-30T13:00:00.000Z',
      '2026-11-30T14:00:00.000Z',
      '2026-11-30T14:30:00.000Z',
    ]);
  });

  it('ConsultarDisponibilidadUseCase respeta bloqueos activos y conserva fechas no bloqueadas en rango multi-día', async () => {
    const { repo } = crearRepoMock({
      schedules: [turnoLunes],
      blocks: [
        {
          id: 'blk-1',
          doctorId: turnoLunes.doctorId,
          date: '2026-11-30',
          reason: 'Licencia médica institucional',
          blockedByUserId: 'admin-1',
          active: true,
        },
        {
          id: 'blk-2',
          doctorId: turnoLunes.doctorId,
          date: '2026-12-07',
          reason: 'Bloqueo levantado previamente',
          blockedByUserId: 'admin-1',
          active: false,
        },
      ],
    });

    const useCase = new ConsultarDisponibilidadUseCase(repo);
    const res = await useCase.execute({
      doctorId: turnoLunes.doctorId,
      dateFrom: '2026-11-30',
      dateTo: '2026-12-07',
    });

    // 2026-11-30 bloqueado (0 cupos); 2026-12-07 desbloqueado (4 cupos exactos en America/Lima)
    expect(res.total).toBe(4);
    expect(res.slots.map((s) => s.dateTime)).toEqual([
      '2026-12-07T13:00:00.000Z',
      '2026-12-07T13:30:00.000Z',
      '2026-12-07T14:00:00.000Z',
      '2026-12-07T14:30:00.000Z',
    ]);
  });
});
