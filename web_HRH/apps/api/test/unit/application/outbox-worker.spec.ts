import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OutboxWorker } from '../../../src/modules/identity/infrastructure/messaging/outbox.worker';
import type { OutboxMessage, OutboxRepository } from '../../../src/modules/identity/application/ports/outbox.repository';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../../src/shared/config/env.schema';
import type { PacientePort } from '../../../src/modules/identity/application/ports/paciente.port';
import type { UsuarioRepository } from '../../../src/modules/identity/application/ports/usuario.repository';
import type { RepresentacionRepository } from '../../../src/modules/identity/application/ports/representacion.repository';
import { Representacion } from '../../../src/modules/identity/domain/entities/representacion';
import type { Transporter } from 'nodemailer';

describe('OutboxWorker — Procesamiento Real de Notificaciones Asíncronas', () => {
  let worker: OutboxWorker;
  let mockOutboxRepo: Partial<OutboxRepository>;
  let mockConfig: Partial<ConfigService<Env, true>>;
  let mockPacientePort: Partial<PacientePort>;
  let mockUsuarioRepo: Partial<UsuarioRepository>;
  let mockRepresentacionRepo: Partial<RepresentacionRepository>;
  let mockTransporter: Partial<Transporter>;

  it('no envía enlaces caducados y solicita eliminación definitiva del secreto', async () => {
    vi.mocked(mockOutboxRepo.claimBatch!).mockResolvedValue([{
      id: 'expired', eventType: 'PASSWORD_RESET_REQUESTED', attempts: 1,
      payload: { email: 'test@example.test', token: 'secret', expira_en: '2000-01-01T00:00:00Z' },
    }]);
    await worker.procesar();
    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith('expired', 'Enlace vencido o sin caducidad válida.', 5);
    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
  });

  it('no persiste el token si SMTP lo incluye en su error', async () => {
    vi.mocked(mockOutboxRepo.claimBatch!).mockResolvedValue([{
      id: 'sensitive', eventType: 'PASSWORD_RESET_REQUESTED', attempts: 1,
      payload: { email: 'test@example.test', token: 'secret-token', expira_en: new Date(Date.now() + 60_000).toISOString() },
    }]);
    vi.mocked(mockTransporter.sendMail!).mockRejectedValue(new Error('SMTP secret-token') as never);
    await worker.procesar();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith('sensitive', 'No se pudo enviar el enlace de contraseña; detalle sensible omitido.', 1);
  });

  beforeEach(() => {
    vi.clearAllMocks();

    mockOutboxRepo = {
      claimBatch: vi.fn(),
      markSent: vi.fn().mockResolvedValue(undefined),
      markFailed: vi.fn().mockResolvedValue(undefined),
    };

    mockConfig = {
      get: vi.fn((key: string) => {
        if (key === 'SMTP_HOST') return 'smtp.hospital.pe';
        if (key === 'SMTP_PORT') return 587;
        if (key === 'SMTP_FROM') return 'notificaciones@hospital.pe';
        if (key === 'NODE_ENV') return 'test';
        return undefined;
      }) as never,
    };

    mockPacientePort = {
      findById: vi.fn(async (id: string) => {
        if (id === 'patient-123') {
          return {
            id: 'patient-123',
            userId: 'user-patient-123',
            documentType: 'DNI',
            documentNumber: '12345678',
            firstName: 'Rosa',
            lastName: 'Pérez',
            birthDate: new Date('1990-01-01'),
            legalGuardianUserId: null,
          };
        }
        if (id === 'paciente-sin-usuario') {
          return {
            id: 'paciente-sin-usuario',
            userId: null,
            documentType: 'DNI',
            documentNumber: '87654321',
            firstName: 'Carlos',
            lastName: 'Gómez',
            birthDate: new Date('1985-05-10'),
            legalGuardianUserId: null,
          };
        }
        if (id === 'paciente-menor-1') {
          return {
            id: 'paciente-menor-1',
            userId: null,
            documentType: 'DNI',
            documentNumber: '60123456',
            firstName: 'Mateo',
            lastName: 'Salazar',
            birthDate: new Date('2018-03-15'),
            legalGuardianUserId: 'usuario-padre-uuid',
          };
        }
        return null;
      }),
    };

    mockUsuarioRepo = {
      findById: vi.fn(async (id: string) => {
        if (id === 'user-patient-123') {
          return {
            id: 'user-patient-123',
            email: 'rosa.perez@correo.com',
          } as never;
        }
        return null;
      }),
    };

    mockRepresentacionRepo = {
      findActive: vi.fn().mockResolvedValue(null),
      list: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    };

    mockTransporter = {
      sendMail: vi.fn().mockResolvedValue({ messageId: 'msg-ok-1' }),
    };

    worker = new OutboxWorker(
      mockOutboxRepo as OutboxRepository,
      mockConfig as ConfigService<Env, true>,
      mockPacientePort as PacientePort,
      mockUsuarioRepo as UsuarioRepository,
      mockRepresentacionRepo as RepresentacionRepository,
      mockTransporter as Transporter,
    );
  });

  it('procesa y despacha APPOINTMENT_CANCELLED_BY_HOSPITAL marcando como SENT', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-1',
      eventType: 'APPOINTMENT_CANCELLED_BY_HOSPITAL',
      attempts: 1,
      payload: {
        appointmentId: 'c-1',
        appointmentCode: 'CIT-2026-000100',
        patientId: 'patient-123',
        doctorName: 'Dr. Jhony Mendoza',
        specialtyName: 'Cardiología',
        date: '2026-11-25',
        reason: 'Descanso médico facultativo',
        notice: 'Reprograme sin penalidad.',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);
    expect(mockTransporter.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rosa.perez@correo.com',
        subject: expect.stringContaining('Cancelación de cita médica'),
        text: expect.stringContaining('CIT-2026-000100'),
      }),
    );
    expect(mockOutboxRepo.markSent).toHaveBeenCalledWith('outbox-1');
    expect(mockOutboxRepo.markFailed).not.toHaveBeenCalled();
  });

  it('procesa y despacha APPOINTMENT_CONFIRMED marcando como SENT', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-confirmed-1',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-10',
        appointmentCode: 'CIT-2026-000555',
        patientId: 'patient-123',
        doctorName: 'Dr. Roberto Mendoza',
        specialtyName: 'Cardiología',
        dateTime: '2026-11-25T09:00:00.000Z',
        consultorio: 'Consultorio 201',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);
    expect(mockTransporter.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rosa.perez@correo.com',
        subject: expect.stringContaining('Confirmación de Cita Médica'),
        text: expect.stringContaining('CIT-2026-000555'),
      }),
    );
    expect(mockOutboxRepo.markSent).toHaveBeenCalledWith('outbox-confirmed-1');
    expect(mockOutboxRepo.markFailed).not.toHaveBeenCalled();
  });

  it('procesa y despacha APPOINTMENT_CANCELLED marcando como SENT', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-cancelled-1',
      eventType: 'APPOINTMENT_CANCELLED',
      attempts: 1,
      payload: {
        appointmentId: 'c-11',
        appointmentCode: 'CIT-2026-000556',
        patientId: 'patient-123',
        dateTime: '2026-11-25T10:00:00.000Z',
        cancellationReason: 'Motivos de viaje imprevisto',
        cancelledAt: '2026-11-23T08:00:00.000Z',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);
    expect(mockTransporter.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rosa.perez@correo.com',
        subject: expect.stringContaining('Cancelación de Cita Médica'),
        text: expect.stringContaining('CIT-2026-000556'),
      }),
    );
    expect(mockOutboxRepo.markSent).toHaveBeenCalledWith('outbox-cancelled-1');
    expect(mockOutboxRepo.markFailed).not.toHaveBeenCalled();
  });

  it('procesa y despacha DIAGNOSTIC_RESULT_PUBLISHED sin exponer datos clínicos sensibles', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-2',
      eventType: 'DIAGNOSTIC_RESULT_PUBLISHED',
      attempts: 1,
      payload: {
        resultId: 'res-99',
        patientId: 'patient-123',
        serviceType: 'LABORATORIO',
        examName: 'Perfil Lipídico Completo',
        doctorName: 'Dra. María Castro',
        doctorCmp: 'CMP-78901',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    const sendMailMock = mockTransporter.sendMail as ReturnType<typeof vi.fn>;
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const sendMailCalls = sendMailMock.mock.calls;
    const [primera] = sendMailCalls;
    const [arg0] = primera ?? [];
    const llamada = (arg0 ?? {}) as Record<string, string>;
    expect(llamada['to']).toBe('rosa.perez@correo.com');
    expect(llamada['subject']).toContain('Resultado de examen clínico disponible');
    // Verificar que no contenga valores ni diagnósticos
    expect(llamada['text']).not.toContain('positivo');
    expect(llamada['text']).not.toContain('patológico');
    expect(mockOutboxRepo.markSent).toHaveBeenCalledWith('outbox-2');
  });

  it('marca como FAILED si el proveedor SMTP falla (sin afectar cita ya guardada)', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-fail',
      eventType: 'APPOINTMENT_CANCELLED_BY_HOSPITAL',
      attempts: 2,
      payload: {
        patientId: 'patient-123',
        appointmentCode: 'CIT-1',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);
    mockTransporter.sendMail = vi.fn().mockRejectedValue(new Error('Conexión rechazada por servidor SMTP'));

    await worker.procesar();

    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-fail',
      'Conexión rechazada por servidor SMTP',
      2,
    );
  });

  it('falla con markFailed si el paciente no tiene correo electrónico', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-sin-email',
      eventType: 'APPOINTMENT_CANCELLED_BY_HOSPITAL',
      attempts: 1,
      payload: {
        patientId: 'paciente-fantasma',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-sin-email',
      expect.stringContaining('No se encontró dirección de correo'),
      1,
    );
  });

  it('NUNCA marca como SENT un evento con eventType desconocido y lo envía a markFailed', async () => {
    const mensajeDesconocido: OutboxMessage = {
      id: 'outbox-unknown',
      eventType: 'EVENTO_INVENTADO_NO_SOPORTADO',
      attempts: 1,
      payload: {},
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensajeDesconocido]);

    await worker.procesar();

    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-unknown',
      expect.stringContaining('Tipo de evento outbox desconocido o sin manejador asignado'),
      1,
    );
  });

  it('formatea la fecha y hora en el correo en zona horaria America/Lima (Hora de Perú, UTC-5) deterministamente (Hallazgo 5)', async () => {
    // 14:30 UTC = 09:30 America/Lima
    const mensaje: OutboxMessage = {
      id: 'outbox-tz-1',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-tz-1',
        appointmentCode: 'CIT-2026-000777',
        patientId: 'patient-123',
        doctorName: 'Dr. Roberto Mendoza',
        specialtyName: 'Cardiología',
        dateTime: '2026-11-25T14:30:00.000Z',
        consultorio: 'Consultorio 201',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);
    expect(mockTransporter.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rosa.perez@correo.com',
        text: expect.stringContaining('25/11/2026 09:30 (Hora de Perú, UTC-5)'),
      }),
    );
    expect(mockOutboxRepo.markSent).toHaveBeenCalledWith('outbox-tz-1');
  });

  it('NUNCA envía la notificación de cita al personal de admisión (actorUserId) si el paciente no tiene usuario ni correo (Hallazgo 2)', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-ventanilla-1',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-ventanilla-1',
        appointmentCode: 'CIT-2026-000888',
        patientId: 'paciente-sin-usuario',
        doctorName: 'Dr. Roberto Mendoza',
        specialtyName: 'Cardiología',
        dateTime: '2026-11-25T14:30:00.000Z',
        consultorio: 'Consultorio 201',
        actorUserId: 'empleado-admision-uuid', // Personal del hospital en ventanilla
      },
    };

    // El empleado de admisión SÍ tiene correo institucional
    mockUsuarioRepo.findById = vi.fn(async (id: string) => {
      if (id === 'empleado-admision-uuid') {
        return { id, email: 'admision1@hospital.pe' } as never;
      }
      return null;
    });

    // Pero NO es representante legal del paciente
    mockRepresentacionRepo.findActive = vi.fn().mockResolvedValue(null);
    mockRepresentacionRepo.list = vi.fn().mockResolvedValue({ items: [], total: 0 });

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    // Comprobar que NUNCA se envió el correo de la cita médica al empleado de admisión
    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-ventanilla-1',
      expect.stringContaining('No se encontró dirección de correo autorizada para el paciente'),
      1,
    );
  });

  it('despacha la notificación al representante legal si el paciente no tiene usuario y la representación es ACTIVA, vigente y con alcance CITAS (Hallazgo 2)', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-rep-1',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-rep-1',
        appointmentCode: 'CIT-2026-000999',
        patientId: 'paciente-menor-1',
        doctorName: 'Dr. Roberto Mendoza',
        specialtyName: 'Pediatría',
        dateTime: '2026-11-25T15:00:00.000Z',
        consultorio: 'Consultorio 105',
        actorUserId: 'usuario-padre-uuid',
      },
    };

    const ahora = new Date();
    const repActivaVigente = new Representacion({
      id: 'rep-valida-1',
      pacienteId: 'paciente-menor-1',
      representanteUsuarioId: 'usuario-padre-uuid',
      estado: 'ACTIVA',
      alcances: ['CITAS'],
      iniciaEn: new Date(ahora.getTime() - 24 * 3600 * 1000),
      finalizaEn: new Date(ahora.getTime() + 365 * 24 * 3600 * 1000),
      solicitadoPor: 'usuario-padre-uuid',
      otorgadoPor: 'admin-uuid',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date(),
      actualizadaEn: new Date(),
    });

    mockRepresentacionRepo.findActive = vi.fn().mockResolvedValue(repActivaVigente);
    mockUsuarioRepo.findById = vi.fn(async (id: string) => {
      if (id === 'usuario-padre-uuid') {
        return { id, email: 'padre.familia@gmail.com' } as never;
      }
      return null;
    });

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    // Debe despachar al correo del representante legal autorizado
    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);
    expect(mockTransporter.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'padre.familia@gmail.com',
        text: expect.stringContaining('CIT-2026-000999'),
      }),
    );
    expect(mockOutboxRepo.markSent).toHaveBeenCalledWith('outbox-rep-1');
  });

  it('rechaza el despacho al representante si la representación no cubre el alcance requerido o está vencida (Hallazgo 2)', async () => {
    const mensaje: OutboxMessage = {
      id: 'outbox-rep-vencida',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-rep-2',
        appointmentCode: 'CIT-2026-001000',
        patientId: 'paciente-menor-1',
        doctorName: 'Dr. Roberto Mendoza',
        specialtyName: 'Pediatría',
        dateTime: '2026-11-25T15:00:00.000Z',
        consultorio: 'Consultorio 105',
        actorUserId: 'usuario-padre-vencido',
      },
    };

    const ahora = new Date();
    // Representación con alcance solo para DATOS_PERSONALES (sin CITAS)
    const repSinAlcance = new Representacion({
      id: 'rep-invalida-1',
      pacienteId: 'paciente-menor-1',
      representanteUsuarioId: 'usuario-padre-vencido',
      estado: 'ACTIVA',
      alcances: ['DATOS_PERSONALES'],
      iniciaEn: new Date(ahora.getTime() - 48 * 3600 * 1000),
      finalizaEn: new Date(ahora.getTime() + 365 * 24 * 3600 * 1000),
      solicitadoPor: 'usuario-padre-vencido',
      otorgadoPor: 'admin-uuid',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date(),
      actualizadaEn: new Date(),
    });

    mockRepresentacionRepo.findActive = vi.fn().mockResolvedValue(repSinAlcance);
    mockRepresentacionRepo.list = vi.fn().mockResolvedValue({ items: [], total: 0 });

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-rep-vencida',
      expect.stringContaining('No se encontró dirección de correo autorizada para el paciente'),
      1,
    );
  });

  it('Prueba A: sin patientId y con email/patientEmail en payload, NO envía notificación de paciente y marca FAILED', async () => {
    const mensajeSinPatientId: OutboxMessage = {
      id: 'outbox-sin-patient-id-con-email',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-atajo-1',
        appointmentCode: 'CIT-2026-009001',
        email: 'intruso@correo-externo.com',
        patientEmail: 'intruso@correo-externo.com',
        doctorName: 'Dr. Roberto Mendoza',
        specialtyName: 'Cardiología',
        dateTime: '2026-11-25T14:30:00.000Z',
        consultorio: 'Consultorio 201',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensajeSinPatientId]);

    await worker.procesar();

    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-sin-patient-id-con-email',
      expect.stringContaining('Identificador de paciente obligatorio'),
      1,
    );
  });

  it('Prueba B1: paciente válido con contacto registrado e email ajeno en payload ignora el email ajeno y envía solo al correo registrado', async () => {
    const mensajeEmailAjeno: OutboxMessage = {
      id: 'outbox-email-ajeno-1',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-atajo-2',
        appointmentCode: 'CIT-2026-009002',
        patientId: 'patient-123',
        email: 'ajeno.no.autorizado@atacante.com',
        patientEmail: 'otro.ajeno@atacante.com',
        doctorName: 'Dr. Roberto Mendoza',
        specialtyName: 'Cardiología',
        dateTime: '2026-11-25T14:30:00.000Z',
        consultorio: 'Consultorio 201',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensajeEmailAjeno]);

    await worker.procesar();

    expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1);
    expect(mockTransporter.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rosa.perez@correo.com',
      }),
    );
    expect(mockTransporter.sendMail).not.toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ajeno.no.autorizado@atacante.com',
      }),
    );
    expect(mockTransporter.sendMail).not.toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'otro.ajeno@atacante.com',
      }),
    );
    expect(mockOutboxRepo.markSent).toHaveBeenCalledWith('outbox-email-ajeno-1');
  });

  it('Prueba B2: paciente válido sin correo registrado y con email ajeno en payload NO envía al correo del payload y marca FAILED', async () => {
    const mensajeSinContactoConPayloadEmail: OutboxMessage = {
      id: 'outbox-email-ajeno-2',
      eventType: 'DIAGNOSTIC_RESULT_PUBLISHED',
      attempts: 1,
      payload: {
        resultId: 'res-atajo-3',
        patientId: 'paciente-sin-usuario',
        email: 'ajeno.no.autorizado@atacante.com',
        patientEmail: 'ajeno.no.autorizado@atacante.com',
        serviceType: 'LABORATORIO',
        examName: 'Hemograma Completo',
        doctorName: 'Dra. María Castro',
        doctorCmp: 'CMP-78901',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensajeSinContactoConPayloadEmail]);

    await worker.procesar();

    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-email-ajeno-2',
      expect.stringContaining('No se encontró dirección de correo autorizada para el paciente'),
      1,
    );
  });

  it('Prueba D2: representante con vínculo vencido temporalmente NO recibe notificación aunque el estado figure ACTIVA', async () => {
    const ahora = new Date();
    const repExpirada = new Representacion({
      id: 'rep-expirada-tiempo',
      pacienteId: 'paciente-menor-1',
      representanteUsuarioId: 'usuario-padre-uuid',
      estado: 'ACTIVA',
      alcances: ['CITAS'],
      iniciaEn: new Date(ahora.getTime() - 30 * 24 * 3600 * 1000),
      finalizaEn: new Date(ahora.getTime() - 60 * 1000), // expiró hace 1 minuto
      solicitadoPor: 'usuario-padre-uuid',
      otorgadoPor: 'admin-uuid',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date(),
      actualizadaEn: new Date(),
    });

    mockRepresentacionRepo.findActive = vi.fn().mockResolvedValue(repExpirada);
    mockRepresentacionRepo.list = vi.fn().mockResolvedValue({ items: [repExpirada], total: 1 });
    mockUsuarioRepo.findById = vi.fn(async (id: string) => {
      if (id === 'usuario-padre-uuid') {
        return { id, email: 'padre.expirado@gmail.com' } as never;
      }
      return null;
    });

    const mensaje: OutboxMessage = {
      id: 'outbox-rep-expirada-tiempo',
      eventType: 'APPOINTMENT_CONFIRMED',
      attempts: 1,
      payload: {
        appointmentId: 'c-rep-exp',
        appointmentCode: 'CIT-2026-009004',
        patientId: 'paciente-menor-1',
        actorUserId: 'usuario-padre-uuid',
        dateTime: '2026-11-25T15:00:00.000Z',
      },
    };

    mockOutboxRepo.claimBatch = vi.fn().mockResolvedValue([mensaje]);

    await worker.procesar();

    expect(mockTransporter.sendMail).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markSent).not.toHaveBeenCalled();
    expect(mockOutboxRepo.markFailed).toHaveBeenCalledWith(
      'outbox-rep-expirada-tiempo',
      expect.stringContaining('No se encontró dirección de correo autorizada para el paciente'),
      1,
    );
  });
});
