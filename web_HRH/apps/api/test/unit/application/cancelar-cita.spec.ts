import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppException } from '../../../src/shared/http/app.exception';
import { CancelarCitaUseCase } from '../../../src/modules/appointments/application/use-cases/cancelar-cita.usecase';
import type { AgendaTransaction, AgendaUnitOfWork } from '../../../src/modules/appointments/application/ports/agenda-unit-of-work.port';
import type { CitaRepository } from '../../../src/modules/appointments/application/ports/cita.repository';
import type { DisponibilidadRepository } from '../../../src/modules/appointments/application/ports/disponibilidad.repository';
import type { AuditoriaServicePort } from '../../../src/modules/identity/application/ports/auditoria.service.port';
import { Cita } from '../../../src/modules/appointments/domain/entities/cita';

describe('CancelarCitaUseCase (A05)', () => {
  let useCase: CancelarCitaUseCase;
  let unitOfWorkMock: AgendaUnitOfWork;
  let outboxRepoMock: { enqueue: ReturnType<typeof vi.fn> };
  let citaRepoMock: Partial<CitaRepository>;
  let auditServiceMock: Partial<AuditoriaServicePort>;

  const fechaFuturaValida = new Date(Date.now() + 48 * 3600 * 1000); // 48 horas en el futuro
  const fechaFuturaInvalida = new Date(Date.now() + 10 * 3600 * 1000); // 10 horas en el futuro (< 24h)

  beforeEach(() => {
    auditServiceMock = {
      append: vi.fn().mockResolvedValue(undefined),
    };
    outboxRepoMock = {
      enqueue: vi.fn().mockResolvedValue(undefined),
    };
    unitOfWorkMock = {
      async execute<T>(_docId: string, op: (tx: AgendaTransaction) => Promise<T>): Promise<T> {
        return op({
          disponibilidad: {} as DisponibilidadRepository,
          citas: citaRepoMock as CitaRepository,
          outbox: outboxRepoMock,
          auditoria: auditServiceMock as AuditoriaServicePort,
        });
      },
    };
  });

  it('cancela exitosamente una cita cuando se solicita con más de 24 horas de anticipación', async () => {
    const citaExistente = new Cita({
      id: 'cita-uuid-1',
      codigo: 'CIT-2026-000101',
      pacienteId: 'patient-uuid-1',
      medicoId: 'doctor-uuid-1',
      especialidadId: 'specialty-uuid-1',
      fechaHora: fechaFuturaValida,
      estado: 'RESERVADA',
      consultorio: 'Consultorio 104',
      canalReserva: 'WEB',
      reservadoPorUsuarioId: 'user-uuid-1',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    citaRepoMock = {
      findById: vi.fn().mockResolvedValue(citaExistente),
      save: vi.fn().mockResolvedValue(undefined),
    };

    useCase = new CancelarCitaUseCase(
      unitOfWorkMock,
      citaRepoMock as CitaRepository,
    );

    const resultado = await useCase.execute({
      appointmentId: 'cita-uuid-1',
      reason: 'Cruce con horario laboral',
      actorUserId: 'user-uuid-1',
      actorRoles: ['PACIENTE'],
      ipOrigin: '127.0.0.1',
    });

    expect(resultado.status).toBe('CANCELADA');
    expect(resultado.cancellationReason).toBe('Cruce con horario laboral');
    expect(citaRepoMock.save).toHaveBeenCalledOnce();
    expect(auditServiceMock.append).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEvento: 'APPOINTMENT_CANCELLED',
        resultado: 'SUCCESS',
      }),
    );
  });

  it('no ejecuta save compensatorio manual si la auditoría falla (la transacción atómica gestiona el rollback) (T047)', async () => {
    const citaExistente = new Cita({
      id: 'cita-uuid-rollback',
      codigo: 'CIT-2026-000105',
      pacienteId: 'patient-uuid-1',
      medicoId: 'doctor-uuid-1',
      especialidadId: 'specialty-uuid-1',
      fechaHora: fechaFuturaValida,
      estado: 'RESERVADA',
      consultorio: 'Consultorio 104',
      canalReserva: 'WEB',
      reservadoPorUsuarioId: 'user-uuid-1',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    const guardadas: Cita[] = [];
    citaRepoMock = {
      findById: vi.fn().mockResolvedValue(citaExistente),
      save: vi.fn().mockImplementation(async (c: Cita) => {
        guardadas.push(c);
      }),
    };

    auditServiceMock.append = vi.fn().mockRejectedValue(new Error('Fallo de red en auditoría'));

    useCase = new CancelarCitaUseCase(
      unitOfWorkMock,
      citaRepoMock as CitaRepository,
    );

    await expect(
      useCase.execute({
        appointmentId: 'cita-uuid-rollback',
        reason: 'Imprevisto',
        actorUserId: 'user-uuid-1',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('Fallo de red en auditoría');

    // Comprobar que save NO fue llamado una segunda vez para revertir (sin compensación manual; rollback en UoW)
    expect(guardadas.length).toBe(1);
    expect(guardadas[0]?.estado).toBe('CANCELADA');
  });

  it('rechaza la cancelación con error si faltan menos de 24 horas y el actor es un paciente', async () => {
    const citaTardia = new Cita({
      id: 'cita-uuid-2',
      codigo: 'CIT-2026-000102',
      pacienteId: 'patient-uuid-1',
      medicoId: 'doctor-uuid-1',
      especialidadId: 'specialty-uuid-1',
      fechaHora: fechaFuturaInvalida,
      estado: 'RESERVADA',
      consultorio: 'Consultorio 104',
      canalReserva: 'WEB',
      reservadoPorUsuarioId: 'user-uuid-1',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    citaRepoMock = {
      findById: vi.fn().mockResolvedValue(citaTardia),
      save: vi.fn().mockResolvedValue(undefined),
    };

    useCase = new CancelarCitaUseCase(
      unitOfWorkMock,
      citaRepoMock as CitaRepository,
    );

    await expect(
      useCase.execute({
        appointmentId: 'cita-uuid-2',
        reason: 'Imprevisto de último minuto',
        actorUserId: 'user-uuid-1',
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow(AppException);
    expect(citaRepoMock.save).not.toHaveBeenCalled();
  });
});
