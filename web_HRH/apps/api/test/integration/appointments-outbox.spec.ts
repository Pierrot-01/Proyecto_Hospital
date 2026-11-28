import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { drizzle } from 'drizzle-orm/node-postgres';
import {
  crearAppDePrueba,
  integracionActiva,
  obtenerCsrf,
  PREFIJO,
} from './helpers/app';
import {
  conexionAdmin,
  crearUsuarioDePrueba,
  eliminarUsuario,
  type UsuarioDePrueba,
} from './helpers/db';
import * as identitySchema from '../../src/modules/identity/infrastructure/persistence/schema';
import * as appointmentsSchema from '../../src/modules/appointments/infrastructure/persistence/schema';
import { AgendaDrizzleUnitOfWork } from '../../src/modules/appointments/infrastructure/persistence/agenda-unit-of-work';
import type {
  AgendaTransaction,
  AgendaUnitOfWork,
} from '../../src/modules/appointments/application/ports/agenda-unit-of-work.port';
import { ReservarCitaUseCase } from '../../src/modules/appointments/application/use-cases/reservar-cita.usecase';
import { CancelarCitaUseCase } from '../../src/modules/appointments/application/use-cases/cancelar-cita.usecase';
import { OutboxWorker } from '../../src/modules/identity/infrastructure/messaging/outbox.worker';
import {
  OUTBOX_REPOSITORY,
  PACIENTE_PORT,
  REPRESENTACION_REPOSITORY,
  USUARIO_REPOSITORY,
} from '../../src/modules/identity/application/ports/tokens';
import type { OutboxRepository } from '../../src/modules/identity/application/ports/outbox.repository';
import type { PacientePort } from '../../src/modules/identity/application/ports/paciente.port';
import type { RepresentacionRepository } from '../../src/modules/identity/application/ports/representacion.repository';
import type { UsuarioRepository } from '../../src/modules/identity/application/ports/usuario.repository';
import { ConfigService } from '@nestjs/config';
import type { Transporter } from 'nodemailer';

class FaultInjectingAgendaUnitOfWork implements AgendaUnitOfWork {
  constructor(
    private readonly realUow: AgendaUnitOfWork,
    private readonly injectFaultOn: 'outbox' | 'auditoria',
  ) {}

  execute<T>(doctorId: string, operation: (tx: AgendaTransaction) => Promise<T>): Promise<T> {
    return this.realUow.execute(doctorId, async (tx) => {
      const proxyTx: AgendaTransaction = {
        disponibilidad: tx.disponibilidad,
        citas: tx.citas,
        outbox: {
          enqueue: async (eventType, payload) => {
            if (this.injectFaultOn === 'outbox') {
              throw new Error('Fallo simulado en outbox para forzar rollback transaccional');
            }
            return tx.outbox.enqueue(eventType, payload);
          },
        },
        auditoria: {
          append: async (evento) => {
            if (this.injectFaultOn === 'auditoria') {
              throw new Error('Fallo simulado en auditoría para forzar rollback transaccional');
            }
            return tx.auditoria.append(evento);
          },
        },
      };
      return operation(proxyTx);
    });
  }
}

const suite = integracionActiva ? describe : describe.skip;

suite('Integración: Transaccionalidad de Citas, Eventos Outbox y Despacho Asíncrono (T046 y T047)', () => {
  let app: NestFastifyApplication;
  let db: Client;
  let realUow: AgendaDrizzleUnitOfWork;

  const usuariosCreados: string[] = [];
  const pacientesCreados: string[] = [];
  const especialidadesCreadas: string[] = [];
  const doctoresCreados: string[] = [];
  const schedulesCreados: string[] = [];
  const citasCreadas: string[] = [];
  const outboxCreados: string[] = [];

  const MAILHOG_API = 'http://localhost:8025/api';

  async function purgarMailHog(): Promise<void> {
    try {
      await fetch(`${MAILHOG_API}/v1/messages`, { method: 'DELETE' });
    } catch (e) {
      console.warn(`[cleanup-warning] No se pudo purgar MailHog: ${(e as Error).message}`);
    }
  }

  interface MailHogMessage {
    Content?: {
      Headers?: Record<string, string[]>;
      Body?: string;
    };
  }

  async function obtenerMensajesMailHog(): Promise<MailHogMessage[]> {
    const res = await fetch(`${MAILHOG_API}/v2/messages`);
    if (!res.ok) throw new Error(`Fallo al consultar MailHog: ${res.statusText}`);
    const data = (await res.json()) as { items?: MailHogMessage[] };
    return data.items ?? [];
  }

  beforeAll(async () => {
    app = await crearAppDePrueba();
    db = conexionAdmin();
    await db.connect();

    const drizzleDb = drizzle(db, {
      schema: { ...identitySchema, ...appointmentsSchema },
    });
    realUow = new AgendaDrizzleUnitOfWork(drizzleDb);

    // Limpiar tabla outbox de pruebas previas incompletas para garantizar determinismo
    await db.query('DELETE FROM outbox').catch(() => {});

    await purgarMailHog();
  });

  afterAll(async () => {
    // Limpieza estricta de base de datos en orden inverso de claves foráneas
    for (const outboxId of outboxCreados) {
      await db.query('DELETE FROM outbox WHERE id = $1', [outboxId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar outbox ${outboxId}: ${(e as Error).message}`);
      });
    }
    for (const citaId of citasCreadas) {
      await db.query('DELETE FROM audit_events WHERE resource_id = $1', [citaId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar audit_events de cita ${citaId}: ${(e as Error).message}`);
      });
      await db.query('DELETE FROM appointments WHERE id = $1', [citaId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar cita ${citaId}: ${(e as Error).message}`);
      });
    }
    for (const scheduleId of schedulesCreados) {
      await db.query('DELETE FROM doctor_schedules WHERE id = $1', [scheduleId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar schedule ${scheduleId}: ${(e as Error).message}`);
      });
    }
    for (const doctorId of doctoresCreados) {
      await db.query('DELETE FROM doctors WHERE id = $1', [doctorId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar doctor ${doctorId}: ${(e as Error).message}`);
      });
    }
    for (const specId of especialidadesCreadas) {
      await db.query('DELETE FROM specialties WHERE id = $1', [specId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar specialty ${specId}: ${(e as Error).message}`);
      });
    }
    for (const patId of pacientesCreados) {
      await db.query('DELETE FROM patients WHERE id = $1', [patId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar patient ${patId}: ${(e as Error).message}`);
      });
    }
    for (const id of usuariosCreados) {
      await eliminarUsuario(db, id).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar usuario ${id}: ${(e as Error).message}`);
      });
    }

    await purgarMailHog();
    await db.end();
    await app.close();
  });

  async function crearUsuario(rol: string, email?: string): Promise<UsuarioDePrueba> {
    const u = await crearUsuarioDePrueba(db, { rol, email: email ?? null });
    usuariosCreados.push(u.id);
    return u;
  }

  async function crearFichaPaciente(userId?: string): Promise<string> {
    const id = randomUUID();
    const docNumber = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
    await db.query(
      `INSERT INTO patients (
         id, user_id, document_type, document_number, first_name, last_name,
         birth_date, created_at, updated_at
       ) VALUES ($1, $2, 'DNI', $3, 'Paciente', 'OutboxTest', '1992-06-15', now(), now())`,
      [id, userId ?? null, docNumber],
    );
    pacientesCreados.push(id);
    return id;
  }

  async function crearEspecialidadYDoctor(): Promise<{ specialtyId: string; doctorId: string; docName: string; specName: string }> {
    const specialtyId = randomUUID();
    const specCode = `OUTB-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
    const specName = 'Medicina Interna Outbox';
    await db.query(
      `INSERT INTO specialties (id, code, name, description, active, created_at, updated_at)
       VALUES ($1, $2, $3, 'Especialidad para pruebas de outbox transaccional', true, now(), now())`,
      [specialtyId, specCode, specName],
    );
    especialidadesCreadas.push(specialtyId);

    const docUser = await crearUsuario('MEDICO');
    const doctorId = randomUUID();
    const cmp = `CMP-${Math.floor(10000 + Math.random() * 90000)}`;
    const docName = 'Dr. Prueba Outbox';
    await db.query(
      `INSERT INTO doctors (id, user_id, specialty_id, cmp_number, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, true, now(), now())`,
      [doctorId, docUser.id, specialtyId, cmp],
    );
    doctoresCreados.push(doctorId);

    // Turnos programados de 08:00 a 20:00 para todos los días con slots de 20 minutos
    for (let day = 1; day <= 7; day++) {
      const scheduleId = randomUUID();
      await db.query(
        `INSERT INTO doctor_schedules (
           id, doctor_id, day_of_week, start_time, end_time, slot_duration_minutes,
           consultorio, active, created_at, updated_at
         ) VALUES ($1, $2, $3, '08:00', '20:00', 20, 'Consultorio Outbox 105', true, now(), now())`,
        [scheduleId, doctorId, day],
      );
      schedulesCreados.push(scheduleId);
    }

    return { specialtyId, doctorId, docName, specName };
  }

  async function iniciarSesion(
    agent: ReturnType<typeof request.agent>,
    documento: string,
    password: string,
  ): Promise<void> {
    const csrfToken = await obtenerCsrf(agent);
    await agent
      .post(`${PREFIJO}/auth/login`)
      .set('x-csrf-token', csrfToken)
      .send({
        documentType: 'DNI',
        documentNumber: documento,
        password,
      })
      .expect(200);
  }

  // Identificador compartido para el flujo integrado de reserva -> cancelación -> outbox worker
  let usuarioPacientePrincipal: UsuarioDePrueba;
  let citaCreadaId: string;
  let citaCreadaCodigo: string;
  let pacienteUserId: string;
  let pacienteId: string;
  let pacienteEmail: string;
  let doctorTestId: string;
  let specialtyTestId: string;
  let slotPruebaIso: string;

  it('T046: Reserva exitosa persiste cita RESERVADA, outbox APPOINTMENT_CONFIRMED y auditoría en la misma transacción', async () => {
    pacienteEmail = `paciente.outbox.${Date.now()}@hospital.pe`;
    const usuarioPaciente = await crearUsuario('PACIENTE', pacienteEmail);
    usuarioPacientePrincipal = usuarioPaciente;
    pacienteUserId = usuarioPaciente.id;
    pacienteId = await crearFichaPaciente(pacienteUserId);

    const doc = await crearEspecialidadYDoctor();
    doctorTestId = doc.doctorId;
    specialtyTestId = doc.specialtyId;

    // Calcular fecha futura con slot válido en punto (48 horas después a las 09:00:00.000 UTC)
    const fechaSlot = new Date(Date.now() + 48 * 3600 * 1000);
    fechaSlot.setUTCHours(14, 0, 0, 0); // 14:00 UTC = 09:00 America/Lima
    slotPruebaIso = fechaSlot.toISOString();

    const agent = request.agent(app.getHttpServer());
    await iniciarSesion(agent, usuarioPaciente.documento, usuarioPaciente.password);

    const csrfToken = await obtenerCsrf(agent);
    const res = await agent
      .post(`${PREFIJO}/appointments`)
      .set('x-csrf-token', csrfToken)
      .send({
        doctorId: doctorTestId,
        specialtyId: specialtyTestId,
        dateTime: slotPruebaIso,
        bookingChannel: 'WEB',
      })
      .expect(201);

    citaCreadaId = res.body.id;
    citaCreadaCodigo = res.body.code;
    citasCreadas.push(citaCreadaId);

    expect(res.body.status).toBe('RESERVADA');
    expect(res.body.dateTime).toBe(slotPruebaIso);

    // 1. Verificar persistencia de cita en PostgreSQL
    const resCita = await db.query('SELECT * FROM appointments WHERE id = $1', [citaCreadaId]);
    expect(resCita.rowCount).toBe(1);
    expect(resCita.rows[0].status).toBe('RESERVADA');
    expect(resCita.rows[0].patient_id).toBe(pacienteId);

    // 2. Verificar evento APPOINTMENT_CONFIRMED en outbox en estado PENDING
    const resOutbox = await db.query(
      `SELECT * FROM outbox WHERE event_type = 'APPOINTMENT_CONFIRMED' AND (payload->>'appointmentId') = $1`,
      [citaCreadaId],
    );
    expect(resOutbox.rowCount).toBe(1);
    const outboxRow = resOutbox.rows[0];
    outboxCreados.push(outboxRow.id);
    expect(outboxRow.status).toBe('PENDING');
    expect(outboxRow.payload.appointmentCode).toBe(citaCreadaCodigo);
    expect(outboxRow.payload.patientId).toBe(pacienteId);
    expect(outboxRow.payload.doctorId).toBe(doctorTestId);
    expect(outboxRow.payload.consultorio).toBe('Consultorio Outbox 105');

    // 3. Verificar auditoría inmutable APPOINTMENT_BOOKED
    const resAudit = await db.query(
      `SELECT * FROM audit_events WHERE resource_id = $1 AND event_type = 'APPOINTMENT_BOOKED'`,
      [citaCreadaId],
    );
    expect(resAudit.rowCount).toBe(1);
    expect(resAudit.rows[0].result).toBe('SUCCESS');
    expect(resAudit.rows[0].action).toBe('RESERVAR_CITA');
  });

  it('T046: Fallo transaccional en outbox durante reserva realiza ROLLBACK completo (cero citas huérfanas sin delete compensatorio)', async () => {
    const slotFallo = new Date(Date.now() + 72 * 3600 * 1000);
    slotFallo.setUTCHours(15, 0, 0, 0); // 15:00 UTC = 10:00 America/Lima
    const slotFalloIso = slotFallo.toISOString();

    const uowConFallo = new FaultInjectingAgendaUnitOfWork(realUow, 'outbox');

    const reservarConFallo = new ReservarCitaUseCase(
      uowConFallo,
      app.get('DistributedLockPort'),
    );

    // Ejecutar la reserva: debe fallar cuando outbox.enqueue lance la excepción
    await expect(
      reservarConFallo.execute({
        patientId: pacienteId,
        doctorId: doctorTestId,
        specialtyId: specialtyTestId,
        dateTime: slotFalloIso,
        bookingChannel: 'WEB',
        actorUserId: pacienteUserId,
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('Fallo simulado en outbox para forzar rollback transaccional');

    // Comprobar que en PostgreSQL la cita NUNCA existió (rollback a nivel de base de datos)
    const resCita = await db.query(
      `SELECT count(*)::int FROM appointments WHERE doctor_id = $1 AND date_time = $2`,
      [doctorTestId, slotFallo],
    );
    expect(resCita.rows[0].count).toBe(0);

    // Comprobar que tampoco quedó evento huérfano en outbox
    const resOutbox = await db.query(
      `SELECT count(*)::int FROM outbox WHERE (payload->>'dateTime') = $1`,
      [slotFalloIso],
    );
    expect(resOutbox.rows[0].count).toBe(0);

    // Comprobar que tampoco quedó evento huérfano en auditoría
    const resAudit = await db.query(
      `SELECT count(*)::int FROM audit_events WHERE (metadata->>'fechaHora') = $1`,
      [slotFalloIso],
    );
    expect(resAudit.rows[0].count).toBe(0);
  });

  it('T046: Fallo transaccional en AUDITORÍA durante reserva (después de guardar cita y encolar outbox) realiza ROLLBACK completo (0 citas, 0 outbox, 0 auditoría) (Hallazgo 4)', async () => {
    const slotFalloAudit = new Date(Date.now() + 216 * 3600 * 1000);
    slotFalloAudit.setUTCHours(14, 0, 0, 0); // 14:00 UTC = 09:00 America/Lima
    const slotFalloAuditIso = slotFalloAudit.toISOString();

    const uowConFalloAuditoria = new FaultInjectingAgendaUnitOfWork(realUow, 'auditoria');

    const reservarConFallo = new ReservarCitaUseCase(
      uowConFalloAuditoria,
      app.get('DistributedLockPort'),
    );

    await expect(
      reservarConFallo.execute({
        patientId: pacienteId,
        doctorId: doctorTestId,
        specialtyId: specialtyTestId,
        dateTime: slotFalloAuditIso,
        bookingChannel: 'WEB',
        actorUserId: pacienteUserId,
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('Fallo simulado en auditoría para forzar rollback transaccional');

    // Comprobar: 0 citas confirmadas en PostgreSQL
    const resCita = await db.query(
      `SELECT count(*)::int FROM appointments WHERE doctor_id = $1 AND date_time = $2`,
      [doctorTestId, slotFalloAudit],
    );
    expect(resCita.rows[0].count).toBe(0);

    // Comprobar: 0 eventos outbox encolados
    const resOutbox = await db.query(
      `SELECT count(*)::int FROM outbox WHERE (payload->>'dateTime') = $1`,
      [slotFalloAuditIso],
    );
    expect(resOutbox.rows[0].count).toBe(0);

    // Comprobar: 0 eventos de auditoría persistidos
    const resAudit = await db.query(
      `SELECT count(*)::int FROM audit_events WHERE (metadata->>'fechaHora') = $1 AND (metadata->>'pacienteId') = $2`,
      [slotFalloAuditIso, pacienteId],
    );
    expect(resAudit.rows[0].count).toBe(0);
  });

  it('T047: Cancelación exitosa persiste estado CANCELADA, outbox APPOINTMENT_CANCELLED y auditoría en la misma transacción', async () => {
    const agent = request.agent(app.getHttpServer());
    await iniciarSesion(agent, usuarioPacientePrincipal.documento, usuarioPacientePrincipal.password);

    const csrfToken = await obtenerCsrf(agent);
    const res = await agent
      .post(`${PREFIJO}/appointments/${citaCreadaId}/cancel`)
      .set('x-csrf-token', csrfToken)
      .send({
        reason: 'Imprevisto laboral no postergable',
      })
      .expect(200);

    expect(res.body.status).toBe('CANCELADA');
    expect(res.body.cancelledAt).toBeDefined();

    // 1. Verificar actualización de cita en PostgreSQL
    const resCita = await db.query('SELECT * FROM appointments WHERE id = $1', [citaCreadaId]);
    expect(resCita.rows[0].status).toBe('CANCELADA');
    expect(resCita.rows[0].cancellation_reason).toBe('Imprevisto laboral no postergable');
    expect(resCita.rows[0].cancelled_at).not.toBeNull();

    // 2. Verificar evento APPOINTMENT_CANCELLED en outbox en estado PENDING
    const resOutbox = await db.query(
      `SELECT * FROM outbox WHERE event_type = 'APPOINTMENT_CANCELLED' AND (payload->>'appointmentId') = $1`,
      [citaCreadaId],
    );
    expect(resOutbox.rowCount).toBe(1);
    const outboxRow = resOutbox.rows[0];
    outboxCreados.push(outboxRow.id);
    expect(outboxRow.status).toBe('PENDING');
    expect(outboxRow.payload.appointmentCode).toBe(citaCreadaCodigo);
    expect(outboxRow.payload.cancellationReason).toBe('Imprevisto laboral no postergable');

    // 3. Verificar auditoría inmutable APPOINTMENT_CANCELLED
    const resAudit = await db.query(
      `SELECT * FROM audit_events WHERE resource_id = $1 AND event_type = 'APPOINTMENT_CANCELLED'`,
      [citaCreadaId],
    );
    expect(resAudit.rowCount).toBe(1);
    expect(resAudit.rows[0].result).toBe('SUCCESS');
    expect(resAudit.rows[0].action).toBe('CANCELAR_CITA');
  });

  it('T047: Fallo transaccional en outbox durante cancelación preserva el estado previo RESERVADA mediante rollback de base de datos', async () => {
    // Crear una cita activa RESERVADA directamente para este test
    const slotPreservar = new Date(Date.now() + 96 * 3600 * 1000);
    slotPreservar.setUTCHours(16, 0, 0, 0); // 16:00 UTC = 11:00 America/Lima

    const citaParaFalloId = randomUUID();
    const codigoCitaParaFallo = `CIT-TEST-FAIL-${Math.floor(100_000 + Math.random() * 899_999)}`;
    await db.query(
      `INSERT INTO appointments (
         id, code, patient_id, doctor_id, specialty_id, date_time,
         status, consultorio, booking_channel, booked_by_user_id,
         created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVADA', 'Consultorio Outbox 105', 'WEB', $7, now(), now())`,
      [citaParaFalloId, codigoCitaParaFallo, pacienteId, doctorTestId, specialtyTestId, slotPreservar, pacienteUserId],
    );
    citasCreadas.push(citaParaFalloId);

    const uowConFallo = new FaultInjectingAgendaUnitOfWork(realUow, 'outbox');

    const cancelarConFallo = new CancelarCitaUseCase(
      uowConFallo,
      app.get('CitaRepository'),
    );

    await expect(
      cancelarConFallo.execute({
        appointmentId: citaParaFalloId,
        reason: 'Intento de cancelación con fallo transaccional simulado',
        actorUserId: pacienteUserId,
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('Fallo simulado en outbox para forzar rollback transaccional');

    // Comprobar que en PostgreSQL la cita permanece en su estado anterior RESERVADA
    const resCita = await db.query('SELECT * FROM appointments WHERE id = $1', [citaParaFalloId]);
    expect(resCita.rows[0].status).toBe('RESERVADA');
    expect(resCita.rows[0].cancellation_reason).toBeNull();
    expect(resCita.rows[0].cancelled_at).toBeNull();

    // Comprobar que no existe evento outbox de cancelación para esta cita
    const resOutbox = await db.query(
      `SELECT count(*)::int FROM outbox WHERE (payload->>'appointmentId') = $1 AND event_type = 'APPOINTMENT_CANCELLED'`,
      [citaParaFalloId],
    );
    expect(resOutbox.rows[0].count).toBe(0);
  });

  it('T047: Fallo transaccional en AUDITORÍA durante cancelación (después de actualizar estado y encolar outbox) realiza ROLLBACK completo (Hallazgo 4)', async () => {
    const slotPreservarAudit = new Date(Date.now() + 99 * 3600 * 1000);
    slotPreservarAudit.setUTCHours(15, 0, 0, 0);

    const citaParaFalloAuditId = randomUUID();
    const codigoCitaParaFalloAudit = `CIT-AUD-${Math.floor(100_000 + Math.random() * 899_999)}`;
    await db.query(
      `INSERT INTO appointments (
         id, code, patient_id, doctor_id, specialty_id, date_time,
         status, consultorio, booking_channel, booked_by_user_id,
         created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVADA', 'Consultorio Outbox 105', 'WEB', $7, now(), now())`,
      [citaParaFalloAuditId, codigoCitaParaFalloAudit, pacienteId, doctorTestId, specialtyTestId, slotPreservarAudit, pacienteUserId],
    );
    citasCreadas.push(citaParaFalloAuditId);

    const uowConFalloAuditoria = new FaultInjectingAgendaUnitOfWork(realUow, 'auditoria');

    const cancelarConFallo = new CancelarCitaUseCase(
      uowConFalloAuditoria,
      app.get('CitaRepository'),
    );

    await expect(
      cancelarConFallo.execute({
        appointmentId: citaParaFalloAuditId,
        reason: 'Intento de cancelación con fallo en auditoría simulado',
        actorUserId: pacienteUserId,
        actorRoles: ['PACIENTE'],
        ipOrigin: '127.0.0.1',
      }),
    ).rejects.toThrow('Fallo simulado en auditoría para forzar rollback transaccional');

    // Comprobar que en PostgreSQL la cita permanece intacta en estado RESERVADA
    const resCita = await db.query('SELECT * FROM appointments WHERE id = $1', [citaParaFalloAuditId]);
    expect(resCita.rows[0].status).toBe('RESERVADA');
    expect(resCita.rows[0].cancellation_reason).toBeNull();
    expect(resCita.rows[0].cancelled_at).toBeNull();

    // Comprobar que no existe evento outbox de cancelación para esta cita
    const resOutbox = await db.query(
      `SELECT count(*)::int FROM outbox WHERE (payload->>'appointmentId') = $1 AND event_type = 'APPOINTMENT_CANCELLED'`,
      [citaParaFalloAuditId],
    );
    expect(resOutbox.rows[0].count).toBe(0);

    // Comprobar que no existe registro de auditoría de cancelación para esta cita
    const resAudit = await db.query(
      `SELECT count(*)::int FROM audit_events WHERE resource_id = $1 AND action = 'CANCELAR_CITA'`,
      [citaParaFalloAuditId],
    );
    expect(resAudit.rows[0].count).toBe(0);
  });

  it('Concurrencia real: Dos reservas simultáneas sobre el mismo cupo médico resultan exactamente en 1 éxito y 1 conflicto 409', async () => {
    const usuarioPaciente2 = await crearUsuario('PACIENTE', `paciente2.${Date.now()}@hospital.pe`);
    await crearFichaPaciente(usuarioPaciente2.id);

    const slotConcurrente = new Date(Date.now() + 120 * 3600 * 1000);
    slotConcurrente.setUTCHours(17, 0, 0, 0); // 17:00 UTC = 12:00 America/Lima
    const slotConcurrenteIso = slotConcurrente.toISOString();

    const agent1 = request.agent(app.getHttpServer());
    await iniciarSesion(agent1, usuarioPacientePrincipal.documento, usuarioPacientePrincipal.password);

    const agent2 = request.agent(app.getHttpServer());
    await iniciarSesion(agent2, usuarioPaciente2.documento, usuarioPaciente2.password);

    const csrf1 = await obtenerCsrf(agent1);
    const csrf2 = await obtenerCsrf(agent2);

    const peticion1 = agent1
      .post(`${PREFIJO}/appointments`)
      .set('x-csrf-token', csrf1)
      .send({
        doctorId: doctorTestId,
        specialtyId: specialtyTestId,
        dateTime: slotConcurrenteIso,
        bookingChannel: 'WEB',
      });

    const peticion2 = agent2
      .post(`${PREFIJO}/appointments`)
      .set('x-csrf-token', csrf2)
      .send({
        doctorId: doctorTestId,
        specialtyId: specialtyTestId,
        dateTime: slotConcurrenteIso,
        bookingChannel: 'WEB',
      });

    const [resultado1, resultado2] = await Promise.all([peticion1, peticion2]);
    const respuestas = [resultado1, resultado2];

    const exitosa = respuestas.find((r) => r.status === 201);
    const rechazada = respuestas.find((r) => r.status === 409);

    expect(exitosa).toBeDefined();
    expect(rechazada).toBeDefined();

    if (exitosa?.body?.id) {
      citasCreadas.push(exitosa.body.id);
    }

    // Comprobar que en PostgreSQL existe exactamente 1 cita confirmada para ese cupo
    const resCitas = await db.query(
      `SELECT count(*)::int FROM appointments WHERE doctor_id = $1 AND date_time = $2 AND status = 'RESERVADA'`,
      [doctorTestId, slotConcurrente],
    );
    expect(resCitas.rows[0].count).toBe(1);
  });

  it('B3: OutboxWorker despacha correos a MailHog y actualiza estado a SENT de forma determinista', async () => {
    // Obtener OutboxWorker desde la app NestJS
    const outboxWorker = app.get(OutboxWorker);

    // Procesar lote pendiente
    await outboxWorker.procesar();

    // 1. Verificar en base de datos que los outbox asociados a citaCreadaId pasaron a estado SENT
    const resOutbox = await db.query(
      `SELECT event_type, status, attempts FROM outbox WHERE (payload->>'appointmentId') = $1 ORDER BY created_at ASC`,
      [citaCreadaId],
    );

    expect(resOutbox.rowCount).toBeGreaterThanOrEqual(2);
    for (const fila of resOutbox.rows) {
      expect(fila.status).toBe('SENT');
      expect(fila.attempts).toBe(1);
    }

    // 2. Consultar MailHog HTTP API para verificar que los correos llegaron efectivamente
    const mensajesMailHog = await obtenerMensajesMailHog();
    expect(mensajesMailHog.length).toBeGreaterThanOrEqual(2);

    const correoConfirmacion = mensajesMailHog.find((m) =>
      m.Content?.Body?.includes('confirmada') && m.Content?.Body?.includes(citaCreadaCodigo),
    );
    expect(correoConfirmacion).toBeDefined();
    expect(correoConfirmacion?.Content?.Headers?.To?.[0]).toBe(pacienteEmail);
    expect(correoConfirmacion?.Content?.Body).toContain(citaCreadaCodigo);
    expect(correoConfirmacion?.Content?.Body).toContain('Consultorio Outbox');

    const correoCancelacion = mensajesMailHog.find((m) =>
      m.Content?.Body?.includes('cancelada') && m.Content?.Body?.includes(citaCreadaCodigo),
    );
    expect(correoCancelacion).toBeDefined();
    expect(correoCancelacion?.Content?.Headers?.To?.[0]).toBe(pacienteEmail);
    expect(correoCancelacion?.Content?.Body).toContain(citaCreadaCodigo);
    expect(correoCancelacion?.Content?.Body).toContain('Imprevisto');
  });

  it('B3: Fallo en envío SMTP marca outbox como FAILED sin alterar la cita médica en base de datos', async () => {
    // Crear una cita en base de datos
    const slotSmtp = new Date(Date.now() + 144 * 3600 * 1000);
    slotSmtp.setUTCHours(18, 0, 0, 0);

    const citaSmtpId = randomUUID();
    const codigoSmtp = `CIT-SMTP-${Math.floor(100_000 + Math.random() * 899_999)}`;
    await db.query(
      `INSERT INTO appointments (
         id, code, patient_id, doctor_id, specialty_id, date_time,
         status, consultorio, booking_channel, booked_by_user_id,
         created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVADA', 'Consultorio Outbox 105', 'WEB', $7, now(), now())`,
      [citaSmtpId, codigoSmtp, pacienteId, doctorTestId, specialtyTestId, slotSmtp, pacienteUserId],
    );
    citasCreadas.push(citaSmtpId);

    // Encolar mensaje outbox con patientId real (sin atajo de email en payload)
    const outboxId = randomUUID();
    outboxCreados.push(outboxId);
    await db.query(
      `INSERT INTO outbox (id, event_type, payload, status, attempts)
       VALUES ($1, 'APPOINTMENT_CONFIRMED', $2::jsonb, 'PENDING', 5)`,
      [
        outboxId,
        JSON.stringify({
          appointmentId: citaSmtpId,
          appointmentCode: codigoSmtp,
          patientId: pacienteId,
          doctorName: 'Dr. Prueba Outbox',
          specialtyName: 'Medicina Interna Outbox',
          dateTime: slotSmtp.toISOString(),
          consultorio: 'Consultorio Outbox 105',
        }),
      ],
    );

    // Crear un worker con puertos reales de identidad y un transportador SMTP que simule fallo de red
    const transporterFallo: Partial<Transporter> = {
      sendMail: async () => {
        throw new Error('Connection timeout to SMTP server');
      },
    };

    const outboxRepo = app.get<OutboxRepository>(OUTBOX_REPOSITORY);
    const configService = app.get(ConfigService);
    const pacientePort = app.get<PacientePort>(PACIENTE_PORT);
    const usuarioRepo = app.get<UsuarioRepository>(USUARIO_REPOSITORY);
    const representacionRepo = app.get<RepresentacionRepository>(REPRESENTACION_REPOSITORY);

    const workerConFallo = new OutboxWorker(
      outboxRepo,
      configService,
      pacientePort,
      usuarioRepo,
      representacionRepo,
      transporterFallo as Transporter,
    );

    await workerConFallo.procesar();

    // 1. Verificar que el mensaje outbox pasó a estado FAILED con reintentos agotados
    const resOutbox = await db.query('SELECT status, attempts, last_error FROM outbox WHERE id = $1', [outboxId]);
    expect(resOutbox.rows[0].status).toBe('FAILED');
    expect(resOutbox.rows[0].attempts).toBe(6);
    expect(resOutbox.rows[0].last_error).toContain('Connection timeout to SMTP server');

    // 2. Verificar que la cita en base de datos permanece intacta en estado RESERVADA
    const resCita = await db.query('SELECT status FROM appointments WHERE id = $1', [citaSmtpId]);
    expect(resCita.rows[0].status).toBe('RESERVADA'); // El fallo SMTP NO alteró ni revirtió la cita
  });

  it('B3: Fallo transitorio de SMTP incrementa attempts, programa reintento con backoff y se recupera exitosamente sin alterar la cita médica (Hallazgo 4)', async () => {
    // 1. Crear una cita en base de datos con estado RESERVADA
    const slotSmtpTransient = new Date(Date.now() + 168 * 3600 * 1000);
    slotSmtpTransient.setUTCHours(19, 0, 0, 0); // 19:00 UTC = 14:00 America/Lima

    const citaSmtpId = randomUUID();
    const codigoSmtp = `CIT-SMTP-RETRY-${Math.floor(100_000 + Math.random() * 899_999)}`;
    await db.query(
      `INSERT INTO appointments (
         id, code, patient_id, doctor_id, specialty_id, date_time,
         status, consultorio, booking_channel, booked_by_user_id,
         created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVADA', 'Consultorio Outbox 202', 'WEB', $7, now(), now())`,
      [citaSmtpId, codigoSmtp, pacienteId, doctorTestId, specialtyTestId, slotSmtpTransient, pacienteUserId],
    );
    citasCreadas.push(citaSmtpId);

    // 2. Encolar evento outbox usando exclusivamente patientId real registrado en PostgreSQL (sin atajo de email en payload)
    const outboxId = randomUUID();
    outboxCreados.push(outboxId);
    await db.query(
      `INSERT INTO outbox (id, event_type, payload, status, attempts, next_attempt_at)
       VALUES ($1, 'APPOINTMENT_CONFIRMED', $2::jsonb, 'PENDING', 0, now())`,
      [
        outboxId,
        JSON.stringify({
          appointmentId: citaSmtpId,
          appointmentCode: codigoSmtp,
          patientId: pacienteId,
          doctorName: 'Dr. Roberto Mendoza',
          specialtyName: 'Cardiología',
          dateTime: slotSmtpTransient.toISOString(),
          consultorio: 'Consultorio Outbox 202',
        }),
      ],
    );

    // 3. Crear worker con puertos reales de identidad y transportador transitorio que falla en el primer intento
    let primerIntentoFallido = false;
    const transporterFallo: Partial<Transporter> = {
      sendMail: async () => {
        primerIntentoFallido = true;
        throw new Error('Error transitorio de red SMTP: Connection reset by peer');
      },
    };

    const outboxRepo = app.get<OutboxRepository>(OUTBOX_REPOSITORY);
    const configService = app.get(ConfigService);
    const pacientePort = app.get<PacientePort>(PACIENTE_PORT);
    const usuarioRepo = app.get<UsuarioRepository>(USUARIO_REPOSITORY);
    const representacionRepo = app.get<RepresentacionRepository>(REPRESENTACION_REPOSITORY);

    const workerConFallo = new OutboxWorker(
      outboxRepo,
      configService,
      pacientePort,
      usuarioRepo,
      representacionRepo,
      transporterFallo as Transporter,
    );

    // Ejecutar procesamiento con fallo transitorio
    await workerConFallo.procesar();
    expect(primerIntentoFallido).toBe(true);

    // 4. Comprobar que outbox incrementó attempts a 1, status permanece en PENDING (no FAILED)
    // y next_attempt_at está programado en el futuro según política (60s)
    const resPostFallo = await db.query(
      `SELECT status, attempts, last_error, next_attempt_at > now() AS es_futuro,
              extract(epoch from (next_attempt_at - now())) AS segundos_restantes
         FROM outbox WHERE id = $1`,
      [outboxId],
    );
    expect(resPostFallo.rows[0].status).toBe('PENDING');
    expect(resPostFallo.rows[0].attempts).toBe(1);
    expect(resPostFallo.rows[0].last_error).toContain('Error transitorio de red SMTP');
    expect(resPostFallo.rows[0].es_futuro).toBe(true);
    // Verificar política de backoff: primer retraso es aproximadamente 60s
    expect(Number(resPostFallo.rows[0].segundos_restantes)).toBeGreaterThan(30);

    // 5. Comprobar que NO hay reintento prematuro (un claimBatch inmediato no debe reclamar el mensaje)
    const loteInmediato = await outboxRepo.claimBatch(10);
    const mensajeEnLote = loteInmediato.find((m) => m.id === outboxId);
    expect(mensajeEnLote).toBeUndefined();

    // 6. Comprobar que durante todo este fallo la cita médica permanece intacta en PostgreSQL
    const resCitaDuranteFallo = await db.query('SELECT status FROM appointments WHERE id = $1', [citaSmtpId]);
    expect(resCitaDuranteFallo.rows[0].status).toBe('RESERVADA');

    // 7. Simular el paso del tiempo actualizando next_attempt_at al pasado
    await db.query(
      `UPDATE outbox SET next_attempt_at = now() - interval '2 seconds' WHERE id = $1`,
      [outboxId],
    );

    // 8. Reintentar con el OutboxWorker real conectado a MailHog
    const workerReal = app.get<OutboxWorker>(OutboxWorker);
    await workerReal.procesar();

    // 9. Comprobar la transición a SENT con éxito y last_error limpiado
    const resPostRecuperacion = await db.query(
      `SELECT status, attempts, last_error, processed_at IS NOT NULL as tiene_processed_at
         FROM outbox WHERE id = $1`,
      [outboxId],
    );
    expect(resPostRecuperacion.rows[0].status).toBe('SENT');
    expect(resPostRecuperacion.rows[0].attempts).toBe(2);
    expect(resPostRecuperacion.rows[0].last_error).toBeNull();
    expect(resPostRecuperacion.rows[0].tiene_processed_at).toBe(true);

    // 10. Comprobar que la cita médica sigue intacta en estado RESERVADA
    const resCitaFinal = await db.query('SELECT status FROM appointments WHERE id = $1', [citaSmtpId]);
    expect(resCitaFinal.rows[0].status).toBe('RESERVADA');

    // 11. Comprobar que el correo llegó efectivamente a MailHog con la fecha/hora en horario de Perú
    const mensajesMailHog = await obtenerMensajesMailHog();
    const correoReintentado = mensajesMailHog.find((m) =>
      m.Content?.Body?.includes(codigoSmtp),
    );
    expect(correoReintentado).toBeDefined();
    expect(correoReintentado?.Content?.Headers?.To?.[0]).toBe(pacienteEmail);
    expect(correoReintentado?.Content?.Body).toContain('Hora de Per');
    expect(correoReintentado?.Content?.Body).toContain('UTC-5');
  });

  it('Seguridad Outbox: rechaza eventos de paciente sin patientId e ignora correos ajenos inyectados en payload enviando solo al contacto registrado en PostgreSQL', async () => {
    const emailIntrusoSinId = `intruso.sin.id.${Date.now()}@atacante.pe`;
    const emailAjenoInyectado = `ajeno.inyectado.${Date.now()}@atacante.pe`;
    const codigoValido = `CIT-SEC-${Math.floor(100_000 + Math.random() * 899_999)}`;
    const codigoSinId = `CIT-NOID-${Math.floor(100_000 + Math.random() * 899_999)}`;

    const outboxSinPatientId = randomUUID();
    const outboxConEmailAjeno = randomUUID();
    outboxCreados.push(outboxSinPatientId, outboxConEmailAjeno);

    // Caso A: Sin patientId pero con email/patientEmail en payload (attempts = 5 para verificar transición a FAILED)
    await db.query(
      `INSERT INTO outbox (id, event_type, payload, status, attempts, next_attempt_at)
       VALUES ($1, 'APPOINTMENT_CONFIRMED', $2::jsonb, 'PENDING', 5, now())`,
      [
        outboxSinPatientId,
        JSON.stringify({
          appointmentCode: codigoSinId,
          email: emailIntrusoSinId,
          patientEmail: emailIntrusoSinId,
          doctorName: 'Dr. Roberto Mendoza',
          specialtyName: 'Cardiología',
          dateTime: new Date(Date.now() + 192 * 3600 * 1000).toISOString(),
          consultorio: 'Consultorio Outbox 105',
        }),
      ],
    );

    // Caso B: Con patientId válido pero con email/patientEmail ajeno en payload
    await db.query(
      `INSERT INTO outbox (id, event_type, payload, status, attempts, next_attempt_at)
       VALUES ($1, 'APPOINTMENT_CONFIRMED', $2::jsonb, 'PENDING', 0, now())`,
      [
        outboxConEmailAjeno,
        JSON.stringify({
          appointmentCode: codigoValido,
          patientId: pacienteId,
          email: emailAjenoInyectado,
          patientEmail: emailAjenoInyectado,
          doctorName: 'Dr. Roberto Mendoza',
          specialtyName: 'Cardiología',
          dateTime: new Date(Date.now() + 192 * 3600 * 1000).toISOString(),
          consultorio: 'Consultorio Outbox 105',
        }),
      ],
    );

    const workerReal = app.get<OutboxWorker>(OutboxWorker);
    await workerReal.procesar();

    // Verificar Caso A: rechazado sin envío
    const resSinId = await db.query('SELECT status, last_error FROM outbox WHERE id = $1', [outboxSinPatientId]);
    expect(resSinId.rows[0].status).toBe('FAILED');
    expect(resSinId.rows[0].last_error).toContain('Identificador de paciente obligatorio');

    // Verificar Caso B: enviado exclusivamente al contacto registrado del paciente en PostgreSQL
    const resConEmailAjeno = await db.query('SELECT status FROM outbox WHERE id = $1', [outboxConEmailAjeno]);
    expect(resConEmailAjeno.rows[0].status).toBe('SENT');

    const mensajesMailHog = await obtenerMensajesMailHog();
    const enviadoIntrusoSinId = mensajesMailHog.find((m) =>
      m.Content?.Headers?.To?.includes(emailIntrusoSinId) || m.Content?.Body?.includes(codigoSinId),
    );
    expect(enviadoIntrusoSinId).toBeUndefined();

    const enviadoAjeno = mensajesMailHog.find((m) =>
      m.Content?.Headers?.To?.includes(emailAjenoInyectado),
    );
    expect(enviadoAjeno).toBeUndefined();

    const enviadoAutorizado = mensajesMailHog.find((m) =>
      m.Content?.Body?.includes(codigoValido),
    );
    expect(enviadoAutorizado).toBeDefined();
    expect(enviadoAutorizado?.Content?.Headers?.To?.[0]).toBe(pacienteEmail);
  });
});
