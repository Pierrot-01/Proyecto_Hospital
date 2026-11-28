import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BloquearAgendaFuerzaMayorUseCase } from '../../../src/modules/appointments/application/use-cases/bloquear-agenda-fuerza-mayor.usecase';
import { DesbloquearAgendaUseCase } from '../../../src/modules/appointments/application/use-cases/desbloquear-agenda.usecase';
import { Cita } from '../../../src/modules/appointments/domain/entities/cita';
import type {
  DisponibilidadRepository,
  DoctorData,
  ScheduleBlockData,
} from '../../../src/modules/appointments/application/ports/disponibilidad.repository';
import type { CitaRepository } from '../../../src/modules/appointments/application/ports/cita.repository';
import type { OutboxRepository } from '../../../src/modules/identity/application/ports/outbox.repository';

describe('BloquearAgendaFuerzaMayorUseCase & DesbloquearAgendaUseCase', () => {
  let useCase: BloquearAgendaFuerzaMayorUseCase;
  let useCaseDesbloquear: DesbloquearAgendaUseCase;
  const auditMock = { append: vi.fn().mockResolvedValue(undefined) };
  const outboxMock: Partial<OutboxRepository> = {
    enqueue: vi.fn().mockResolvedValue(undefined),
  };

  const doctorMock: DoctorData = {
    id: 'doc-uuid-1',
    userId: 'user-med-1',
    fullName: 'Dr. Jhony Mendoza',
    cmpNumber: 'CMP-45812',
    specialtyId: 'spec-uuid-1',
    specialtyName: 'Cardiología',
    active: true,
  };

  let citasDb: Cita[] = [];
  let bloquesDb: ScheduleBlockData[] = [];

  const fakeCitaRepo: Partial<CitaRepository> = {
    async findActiveByDoctorAndDate(doctorId, dateFrom, dateTo) {
      return citasDb.filter(
        (c) =>
          c.medicoId === doctorId &&
          c.estado === 'RESERVADA' &&
          c.fechaHora >= dateFrom &&
          c.fechaHora <= dateTo,
      );
    },
    async cancelBatch(ids, reason, cancelledByUserId) {
      let count = 0;
      for (const c of citasDb) {
        if (ids.includes(c.id)) {
          c.cancelar(reason, cancelledByUserId, new Date(), true);
          count++;
        }
      }
      return count;
    },
  };

  const fakeDispRepo: Partial<DisponibilidadRepository> = {
    async findDoctorById(id: string) {
      if (id === doctorMock.id) return doctorMock;
      return null;
    },
    async createScheduleBlock(block) {
      bloquesDb.push({
        ...block,
        active: true,
        createdAt: new Date(),
        unblockedAt: null,
        unblockedByUserId: null,
      });
    },
    async unblockSchedule(doctorId, date, unblockedByUserId) {
      const idx = bloquesDb.findIndex((b) => b.doctorId === doctorId && b.date === date && b.active);
      if (idx !== -1) {
        const item = bloquesDb[idx]!;
        bloquesDb[idx] = {
          ...item,
          active: false,
          unblockedAt: new Date(),
          unblockedByUserId,
        };
        return true;
      }
      return false;
    },
    async isDoctorBlockedOnDate(doctorId, date) {
      return bloquesDb.some((b) => b.doctorId === doctorId && b.date === date && b.active);
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    bloquesDb = [];
    citasDb = [
      new Cita({
        id: 'cita-1',
        codigo: 'CIT-2026-000001',
        pacienteId: 'patient-1',
        medicoId: 'doc-uuid-1',
        especialidadId: 'spec-uuid-1',
        fechaHora: new Date('2026-11-25T14:00:00.000Z'), // 09:00 en America/Lima (UTC-5)
        estado: 'RESERVADA',
        consultorio: 'Consultorio 104',
        canalReserva: 'WEB',
        reservadoPorUsuarioId: 'user-patient-1',
        creadoEn: new Date(),
        actualizadoEn: new Date(),
      }),
      new Cita({
        id: 'cita-2',
        codigo: 'CIT-2026-000002',
        pacienteId: 'patient-2',
        medicoId: 'doc-uuid-1',
        especialidadId: 'spec-uuid-1',
        fechaHora: new Date('2026-11-25T14:20:00.000Z'), // 09:20 en America/Lima (UTC-5)
        estado: 'RESERVADA',
        consultorio: 'Consultorio 104',
        canalReserva: 'WEB',
        reservadoPorUsuarioId: 'user-patient-2',
        creadoEn: new Date(),
        actualizadoEn: new Date(),
      }),
    ];

    useCase = new BloquearAgendaFuerzaMayorUseCase({
      execute: async (_doctorId, operation) => operation({
        disponibilidad: fakeDispRepo as DisponibilidadRepository,
        citas: fakeCitaRepo as CitaRepository,
        outbox: outboxMock as OutboxRepository,
        auditoria: auditMock,
      }),
    });

    useCaseDesbloquear = new DesbloquearAgendaUseCase(
      fakeDispRepo as DisponibilidadRepository,
      auditMock,
    );
  });

  it('debe persistir el bloqueo real, cancelar masivamente citas y encolar avisos en Outbox', async () => {
    const res = await useCase.ejecutar(
      {
        doctorId: 'doc-uuid-1',
        date: '2026-11-25',
        reason: 'Descanso médico facultativo por salud del profesional',
      },
      'admin-uuid-1',
    );

    expect(res.affectedAppointmentsCount).toBe(2);
    expect(res.message).toContain('Se cancelaron institucionalmente 2 cita(s)');

    // Verificar persistencia del bloqueo en repositorio
    expect(bloquesDb.length).toBe(1);
    expect(bloquesDb[0]?.active).toBe(true);
    expect(bloquesDb[0]?.date).toBe('2026-11-25');
    expect(bloquesDb[0]?.reason).toContain('Descanso médico');

    // Verificar que el estado de las citas en memoria pasó a CANCELADA_HOSPITAL
    expect(citasDb[0]?.estado).toBe('CANCELADA_HOSPITAL');
    expect(citasDb[1]?.estado).toBe('CANCELADA_HOSPITAL');

    // Verificar encolamiento de 2 eventos outbox
    expect(outboxMock.enqueue).toHaveBeenCalledTimes(2);
    expect(outboxMock.enqueue).toHaveBeenCalledWith(
      'APPOINTMENT_CANCELLED_BY_HOSPITAL',
      expect.objectContaining({
        appointmentId: 'cita-1',
        reason: 'Descanso médico facultativo por salud del profesional',
      }),
    );

    // Verificar auditoría
    expect(auditMock.append).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEvento: 'SCHEDULE_BLOCKED_BY_HOSPITAL',
        recursoTipo: 'APPOINTMENT',
        recursoId: 'doc-uuid-1',
      }),
    );
  });

  it('rechaza con 409 Conflict si la agenda ya se encuentra bloqueada activamente para esa fecha', async () => {
    await useCase.ejecutar(
      {
        doctorId: 'doc-uuid-1',
        date: '2026-11-25',
        reason: 'Feriado regional',
      },
      'admin-uuid-1',
    );

    await expect(
      useCase.ejecutar(
        {
          doctorId: 'doc-uuid-1',
          date: '2026-11-25',
          reason: 'Intento duplicado de bloqueo',
        },
        'admin-uuid-1',
      ),
    ).rejects.toThrow('ya se encuentra bloqueada activamente');
  });

  it('permite reactivar/desbloquear una agenda previamente bloqueada', async () => {
    await useCase.ejecutar(
      {
        doctorId: 'doc-uuid-1',
        date: '2026-11-25',
        reason: 'Permiso médico',
      },
      'admin-uuid-1',
    );

    expect(bloquesDb[0]?.active).toBe(true);

    const resDesbloqueo = await useCaseDesbloquear.ejecutar(
      {
        doctorId: 'doc-uuid-1',
        date: '2026-11-25',
      },
      'admin-uuid-1',
    );

    expect(resDesbloqueo.unblocked).toBe(true);
    expect(bloquesDb[0]?.active).toBe(false);
    expect(auditMock.append).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEvento: 'SCHEDULE_UNBLOCKED_BY_HOSPITAL',
        recursoId: 'doc-uuid-1',
      }),
    );
  });

  it('desbloqueo falla con 404 si no existe un bloqueo activo en esa fecha', async () => {
    await expect(
      useCaseDesbloquear.ejecutar(
        {
          doctorId: 'doc-uuid-1',
          date: '2026-12-01',
        },
        'admin-uuid-1',
      ),
    ).rejects.toThrow('No existe un bloqueo de agenda activo');
  });
});
