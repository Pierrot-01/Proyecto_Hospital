import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FastifyRequest } from 'fastify';
import type { AppointmentTicket } from '@hhrh/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { AppointmentsController } from '../../../src/modules/appointments/presentation/controllers/appointments.controller';
import { AppException, ERRORES } from '../../../src/shared/http/app.exception';
import type { Database } from '../../../src/shared/database/database.module';
import type { CitaRepository } from '../../../src/modules/appointments/application/ports/cita.repository';
import type { ReservarCitaUseCase } from '../../../src/modules/appointments/application/use-cases/reservar-cita.usecase';
import type { CancelarCitaUseCase } from '../../../src/modules/appointments/application/use-cases/cancelar-cita.usecase';
import type { ListarCitasPacienteUseCase } from '../../../src/modules/appointments/application/use-cases/listar-citas-paciente.usecase';
import type { ObtenerTicketCitaUseCase } from '../../../src/modules/appointments/application/use-cases/obtener-ticket-cita.usecase';
import type { UsuarioAutenticado } from '../../../src/modules/identity/presentation/types/authenticated-user';
import { Cita } from '../../../src/modules/appointments/domain/entities/cita';

describe('AppointmentsController - Autorización de Operaciones por Paciente (Hallazgo A01)', () => {
  let controller: AppointmentsController;
  let dbMock: unknown;
  let citaRepoMock: Partial<CitaRepository>;
  let reservarCitaMock: Partial<ReservarCitaUseCase>;
  let cancelarCitaMock: Partial<CancelarCitaUseCase>;
  let listarCitasMock: Partial<ListarCitasPacienteUseCase>;
  let obtenerTicketMock: Partial<ObtenerTicketCitaUseCase>;

  const dialect = new PgDialect();

  const ID_PACIENTE_1 = '11111111-1111-4111-8111-111111111111';
  const ID_PACIENTE_2 = '22222222-2222-4222-8222-222222222222';
  const ID_DOCTOR_1 = '33333333-3333-4333-8333-333333333333';
  const ID_SPECIALTY_1 = '44444444-4444-4444-8444-444444444444';
  const ID_CITA_100 = '55555555-5555-4555-8555-555555555555';

  const usuarioTitular: UsuarioAutenticado = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    roles: ['PACIENTE'],
    permissions: ['appointments:book', 'appointments:cancel', 'appointments:read:self'],
    sessionId: 'sess-1',
  };

  const usuarioAjeno: UsuarioAutenticado = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    roles: ['PACIENTE'],
    permissions: ['appointments:book', 'appointments:cancel', 'appointments:read:self'],
    sessionId: 'sess-2',
  };

  const usuarioRepresentante: UsuarioAutenticado = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    roles: ['REPRESENTANTE'],
    permissions: ['appointments:book', 'appointments:cancel', 'appointments:read:self'],
    sessionId: 'sess-3',
  };

  const usuarioAdmision: UsuarioAutenticado = {
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    roles: ['AGENTE_ADMISION'],
    permissions: ['appointments:book', 'appointments:cancel', 'appointments:read:all'],
    sessionId: 'sess-4',
  };

  const usuarioAdministrador: UsuarioAutenticado = {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    roles: ['ADMINISTRADOR'],
    permissions: ['user:manage', 'role:assign', 'session:revoke:any', 'audit:scope:manage'],
    sessionId: 'sess-5',
  };

  const fechaFuturaSlot = new Date(Date.now() + 86400000);
  fechaFuturaSlot.setUTCSeconds(0, 0);

  const citaPaciente1 = new Cita({
    id: ID_CITA_100,
    codigo: 'CIT-2026-000100',
    pacienteId: ID_PACIENTE_1,
    medicoId: ID_DOCTOR_1,
    especialidadId: ID_SPECIALTY_1,
    fechaHora: fechaFuturaSlot,
    estado: 'RESERVADA',
    consultorio: 'Consultorio 101',
    canalReserva: 'WEB',
    reservadoPorUsuarioId: usuarioTitular.id,
    creadoEn: new Date(),
    actualizadoEn: new Date(),
  });

  interface RepresentacionFixture {
    id: string;
    patientId: string;
    representativeUserId: string;
    status: string;
    scopeCode: string;
    startsAt: Date | null;
    endsAt: Date | null;
  }

  function setupDb(options: {
    pacientes?: Array<{ id: string; userId: string }>;
    representaciones?: RepresentacionFixture[];
  }) {
    const pacientes = options.pacientes ?? [];
    const representaciones = options.representaciones ?? [];

    dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockImplementation(() => {
          return {
            where: vi.fn().mockImplementation((cond: Parameters<typeof dialect.sqlToQuery>[0]) => ({
              limit: vi.fn().mockImplementation(() => {
                const query = dialect.sqlToQuery(cond);
                // Consulta sobre patients:
                // Caso A: patients.id = $1 and patients.user_id = $2
                if (query.params.length === 2) {
                  const [pId, uId] = query.params as [string, string];
                  const match = pacientes.find((p) => p.id === pId && p.userId === uId);
                  return Promise.resolve(match ? [{ id: match.id }] : []);
                }
                // Caso B: patients.user_id = $1
                if (query.params.length === 1) {
                  const [uId] = query.params as [string];
                  const match = pacientes.find((p) => p.userId === uId);
                  return Promise.resolve(match ? [{ id: match.id }] : []);
                }
                return Promise.resolve([]);
              }),
            })),
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockImplementation((cond: Parameters<typeof dialect.sqlToQuery>[0]) => ({
                limit: vi.fn().mockImplementation(() => {
                  const query = dialect.sqlToQuery(cond);

                  // A01: Comprobación estricta del SQL generado por Drizzle:
                  // Debe exigir startsAt y endsAt no nulos, intervalo semiabierto [startsAt, endsAt) y alcance CITAS
                  expect(query.sql).toContain('"representations"."starts_at" is not null');
                  expect(query.sql).toContain('"representations"."ends_at" is not null');
                  expect(query.sql).toContain('"representations"."starts_at" <=');
                  expect(query.sql).toContain('"representations"."ends_at" >');
                  expect(query.sql).not.toContain('is null or');

                  const [pId, repUserId, status, scopeCode, fechaRef1, fechaRef2] = query.params;
                  const ref1 = new Date(fechaRef1 as string | Date).getTime();
                  const ref2 = new Date(fechaRef2 as string | Date).getTime();

                  const validMatch = representaciones.find((r) => {
                    if (r.patientId !== pId) return false;
                    if (r.representativeUserId !== repUserId) return false;
                    if (r.status !== status) return false;
                    if (r.scopeCode !== scopeCode) return false;
                    if (r.startsAt === null || r.endsAt === null) return false;
                    const s = new Date(r.startsAt).getTime();
                    const e = new Date(r.endsAt).getTime();
                    // startsAt <= ahora && endsAt > ahora
                    return s <= ref1 && e > ref2;
                  });

                  if (validMatch) {
                    return Promise.resolve([{ id: validMatch.id }]);
                  }
                  return Promise.resolve([]);
                }),
              })),
            }),
          };
        }),
      }),
    };
  }

  beforeEach(() => {
    citaRepoMock = {
      findById: vi.fn().mockImplementation((id: string) => {
        if (id === ID_CITA_100) return Promise.resolve(citaPaciente1);
        return Promise.resolve(null);
      }),
    };

    reservarCitaMock = {
      execute: vi.fn().mockResolvedValue({
        id: ID_CITA_100,
        code: 'CIT-2026-000100',
        status: 'RESERVADA',
        dateTime: citaPaciente1.fechaHora.toISOString(),
      }),
    };

    cancelarCitaMock = {
      execute: vi.fn().mockResolvedValue({
        id: ID_CITA_100,
        code: 'CIT-2026-000100',
        status: 'CANCELADA',
        cancelledAt: new Date().toISOString(),
      }),
    };

    listarCitasMock = {
      execute: vi.fn().mockResolvedValue({
        items: [],
        page: 1,
        pageSize: 10,
        total: 0,
      }),
    };

    const ticketDummy: AppointmentTicket = {
      appointmentId: ID_CITA_100,
      ticketCode: 'CIT-2026-000100',
      hospitalName: 'Hospital Regional Docente de Las Mercedes - Chiclayo',
      patient: {
        id: ID_PACIENTE_1,
        fullName: 'Paciente Titular',
        documentType: 'DNI',
        documentNumber: '12345678',
      },
      doctor: {
        id: ID_DOCTOR_1,
        fullName: 'Dr. Roberto Mendoza',
        cmpNumber: 'CMP-12345',
        specialty: 'Cardiología',
      },
      schedule: {
        dateTime: citaPaciente1.fechaHora.toISOString(),
        dateFormatted: '2026-11-20',
        timeFormatted: '08:00',
        consultorio: 'Consultorio 101',
      },
      bookingChannel: 'WEB',
      issuedAt: new Date().toISOString(),
      instructions: ['Llegar 15 minutos antes'],
      qrPayload: 'https://hhrh.gob.pe/verify/CIT-2026-000100',
    };

    obtenerTicketMock = {
      execute: vi.fn().mockResolvedValue(ticketDummy),
    };
  });

  function instanciarControlador() {
    return new AppointmentsController(
      reservarCitaMock as ReservarCitaUseCase,
      cancelarCitaMock as CancelarCitaUseCase,
      listarCitasMock as ListarCitasPacienteUseCase,
      obtenerTicketMock as ObtenerTicketCitaUseCase,
      dbMock as Database,
      citaRepoMock as CitaRepository,
    );
  }

  it('permite al paciente titular consultar el ticket de su propia cita', async () => {
    setupDb({
      pacientes: [{ id: ID_PACIENTE_1, userId: usuarioTitular.id }],
    });
    controller = instanciarControlador();

    const ticket = await controller.getTicket(ID_CITA_100, usuarioTitular);
    expect(ticket).toBeDefined();
    expect(ticket.ticketCode).toBe('CIT-2026-000100');
  });

  it('deniega (404 genérico por FR-014) cuando un usuario ajeno intenta consultar el ticket de otro paciente', async () => {
    setupDb({
      pacientes: [{ id: ID_PACIENTE_2, userId: usuarioAjeno.id }],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioAjeno)).rejects.toThrow(
      AppException,
    );

    try {
      await controller.getTicket(ID_CITA_100, usuarioAjeno);
    } catch (err: unknown) {
      if (err instanceof AppException) {
        expect(err.code).toBe(ERRORES.NOT_FOUND);
        expect(err.getStatus()).toBe(404);
      } else {
        throw err;
      }
    }
  });

  it('permite a un representante legal activo con alcance CITAS y vigencia completa obtener el ticket', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-valida-1',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'CITAS',
          startsAt: new Date(ahora - 3600000), // Inició hace 1 hora
          endsAt: new Date(ahora + 3600000),   // Vence en 1 hora
        },
      ],
    });
    controller = instanciarControlador();

    const ticket = await controller.getTicket(ID_CITA_100, usuarioRepresentante);
    expect(ticket).toBeDefined();
    expect(ticket.ticketCode).toBe('CIT-2026-000100');
  });

  it('deniega (404 genérico) si la representación tiene fecha de inicio nula (startsAt is null)', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-incompleta-1',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'CITAS',
          startsAt: null,
          endsAt: new Date(ahora + 3600000),
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );
  });

  it('deniega (404 genérico) si la representación tiene fecha de fin nula (endsAt is null)', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-incompleta-2',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'CITAS',
          startsAt: new Date(ahora - 3600000),
          endsAt: null,
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );
  });

  it('deniega (404 genérico) si la representación es futura (startsAt > ahora)', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-futura-1',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'CITAS',
          startsAt: new Date(ahora + 3600000), // Inicia en 1 hora
          endsAt: new Date(ahora + 7200000),
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );
  });

  it('deniega (404 genérico) si la representación está vencida (endsAt < ahora)', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-vencida-1',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'CITAS',
          startsAt: new Date(ahora - 7200000),
          endsAt: new Date(ahora - 3600000), // Venció hace 1 hora
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );
  });

  it('deniega (404 genérico) exactamente en el límite de expiración (ahora === endsAt) por intervalo semiabierto [startsAt, endsAt)', async () => {
    const ahoraFijo = new Date('2026-11-20T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(ahoraFijo);

    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-limite-exacto',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'CITAS',
          startsAt: new Date('2026-11-20T10:00:00.000Z'),
          endsAt: ahoraFijo, // endsAt === ahora -> gt(endsAt, ahora) debe fallar
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );

    vi.useRealTimers();
  });

  it('deniega (404 genérico) si el estado es REVOCADA o RECHAZADA', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-revocada-1',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'REVOCADA',
          scopeCode: 'CITAS',
          startsAt: new Date(ahora - 3600000),
          endsAt: new Date(ahora + 3600000),
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );
  });

  it('deniega (404 genérico) si la representación sólo tiene alcance RESULTADOS y no CITAS', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-solo-resultados',
          patientId: ID_PACIENTE_1,
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'RESULTADOS', // No CITAS
          startsAt: new Date(ahora - 3600000),
          endsAt: new Date(ahora + 3600000),
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );
  });

  it('deniega (404 genérico) si el vínculo pertenece a un paciente distinto o representante distinto', async () => {
    const ahora = Date.now();
    setupDb({
      pacientes: [],
      representaciones: [
        {
          id: 'rep-otro-paciente',
          patientId: ID_PACIENTE_2, // Ficha del paciente 2, no del paciente 1
          representativeUserId: usuarioRepresentante.id,
          status: 'ACTIVA',
          scopeCode: 'CITAS',
          startsAt: new Date(ahora - 3600000),
          endsAt: new Date(ahora + 3600000),
        },
      ],
    });
    controller = instanciarControlador();

    await expect(controller.getTicket(ID_CITA_100, usuarioRepresentante)).rejects.toThrow(
      AppException,
    );
  });

  it('deniega (404 genérico) a un ADMINISTRADOR que intenta consultar tickets de citas ajenas (no tiene bypass asistencial)', async () => {
    setupDb({
      pacientes: [], // El administrador no tiene ficha de paciente propia ni representación
      representaciones: [],
    });
    controller = instanciarControlador();

    // El rol ADMINISTRADOR no tiene appointment:manage ni es AGENTE_ADMISION
    await expect(controller.getTicket(ID_CITA_100, usuarioAdministrador)).rejects.toThrow(
      AppException,
    );
  });

  it('permite a un AGENTE_ADMISION consultar el ticket de cualquier paciente (atención de ventanilla)', async () => {
    setupDb({
      pacientes: [],
      representaciones: [],
    });
    controller = instanciarControlador();

    const ticket = await controller.getTicket(ID_CITA_100, usuarioAdmision);
    expect(ticket).toBeDefined();
    expect(ticket.ticketCode).toBe('CIT-2026-000100');
  });

  it('deniega (404 genérico) cuando un usuario ajeno intenta cancelar la cita de otro paciente', async () => {
    setupDb({
      pacientes: [{ id: ID_PACIENTE_2, userId: usuarioAjeno.id }],
    });
    controller = instanciarControlador();

    const fakeReq = { ip: '127.0.0.1', headers: {} } as unknown as FastifyRequest;
    await expect(
      controller.cancel(
        ID_CITA_100,
        usuarioAjeno,
        { reason: 'Motivo indebido' },
        fakeReq,
      ),
    ).rejects.toThrow(AppException);
  });

  it('deniega reserva cuando un usuario intenta reservar a nombre de un patientId ajeno sin representación válida', async () => {
    setupDb({
      pacientes: [{ id: ID_PACIENTE_2, userId: usuarioAjeno.id }],
      representaciones: [],
    });
    controller = instanciarControlador();

    const fakeReq = { ip: '127.0.0.1', headers: {} } as unknown as FastifyRequest;
    await expect(
      controller.book(
        usuarioAjeno,
        {
          patientId: ID_PACIENTE_1,
          doctorId: ID_DOCTOR_1,
          specialtyId: ID_SPECIALTY_1,
          dateTime: fechaFuturaSlot.toISOString(),
          bookingChannel: 'WEB',
        },
        fakeReq,
      ),
    ).rejects.toThrow(AppException);
  });

  it('permite a un AGENTE_ADMISION reservar cita para un paciente especificando patientId', async () => {
    setupDb({
      pacientes: [],
      representaciones: [],
    });
    controller = instanciarControlador();

    const fakeReq = { ip: '127.0.0.1', headers: {} } as unknown as FastifyRequest;
    const resultado = await controller.book(
      usuarioAdmision,
      {
        patientId: ID_PACIENTE_1,
        doctorId: ID_DOCTOR_1,
        specialtyId: ID_SPECIALTY_1,
        dateTime: fechaFuturaSlot.toISOString(),
        bookingChannel: 'VENTANILLA',
      },
      fakeReq,
    );

    expect(resultado).toBeDefined();
    expect(resultado.code).toBe('CIT-2026-000100');
  });

  it('rechaza con 400 Bad Request si un AGENTE_ADMISION no especifica patientId al reservar', async () => {
    setupDb({
      pacientes: [],
      representaciones: [],
    });
    controller = instanciarControlador();

    const fakeReq = { ip: '127.0.0.1', headers: {} } as unknown as FastifyRequest;
    await expect(
      controller.book(
        usuarioAdmision,
        {
          // sin patientId
          doctorId: ID_DOCTOR_1,
          specialtyId: ID_SPECIALTY_1,
          dateTime: fechaFuturaSlot.toISOString(),
          bookingChannel: 'VENTANILLA',
        },
        fakeReq,
      ),
    ).rejects.toThrow(AppException);
  });
});
