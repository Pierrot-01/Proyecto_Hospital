import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Client } from 'pg';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

const suite = integracionActiva ? describe : describe.skip;

suite('Integración: Concurrencia Real de Reservas de Citas Médicas (Hallazgo 3)', () => {
  let app: NestFastifyApplication;
  let db: Client;
  const usuariosCreados: string[] = [];
  const pacientesCreados: string[] = [];
  const especialidadesCreadas: string[] = [];
  const doctoresCreados: string[] = [];
  const schedulesCreados: string[] = [];
  const citasCreadas: string[] = [];

  beforeAll(async () => {
    app = await crearAppDePrueba();
    db = conexionAdmin();
    await db.connect();
  });

  afterAll(async () => {
    // Limpieza estricta en orden inverso de claves foráneas con reporte de advertencias
    for (const citaId of citasCreadas) {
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
    await db.end();
    await app.close();
  });

  async function crearUsuario(rol: string): Promise<UsuarioDePrueba> {
    const u = await crearUsuarioDePrueba(db, { rol });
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
       ) VALUES ($1, $2, 'DNI', $3, 'Paciente', 'Concurrente', '1990-01-01', now(), now())`,
      [id, userId ?? null, docNumber],
    );
    pacientesCreados.push(id);
    return id;
  }

  async function crearEspecialidadYDoctor(): Promise<{ specialtyId: string; doctorId: string }> {
    const specialtyId = randomUUID();
    const specCode = `CONC-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
    await db.query(
      `INSERT INTO specialties (id, code, name, description, active, created_at, updated_at)
       VALUES ($1, $2, 'Traumatología Concurrencia', 'Especialidad de prueba concurrente', true, now(), now())`,
      [specialtyId, specCode],
    );
    especialidadesCreadas.push(specialtyId);

    const docUser = await crearUsuario('MEDICO');
    const doctorId = randomUUID();
    const cmp = `CMP-${Math.floor(10000 + Math.random() * 90000)}`;
    await db.query(
      `INSERT INTO doctors (id, user_id, specialty_id, cmp_number, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, true, now(), now())`,
      [doctorId, docUser.id, specialtyId, cmp],
    );
    doctoresCreados.push(doctorId);

    // Turno programado de 08:00 a 20:00 para todos los días con slots de 20 minutos
    for (let day = 1; day <= 7; day++) {
      const scheduleId = randomUUID();
      await db.query(
        `INSERT INTO doctor_schedules (
           id, doctor_id, day_of_week, start_time, end_time, slot_duration_minutes,
           consultorio, active, created_at, updated_at
         ) VALUES ($1, $2, $3, '08:00', '20:00', 20, 'Consultorio Concurrencia 101', true, now(), now())`,
        [scheduleId, doctorId, day],
      );
      schedulesCreados.push(scheduleId);
    }

    return { specialtyId, doctorId };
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

  function generarFechaSlot(diasFuturos = 3, horaHospital = 11, minutoHospital = 0): string {
    const d = new Date();
    d.setDate(d.getDate() + diasFuturos);
    // Lima es UTC-5, así que horaHospital en Lima es horaHospital + 5 en UTC
    d.setUTCHours(horaHospital + 5, minutoHospital, 0, 0);
    return d.toISOString();
  }

  it('procesa dos peticiones simultáneas para el mismo cupo médico: una es confirmada (201) y la otra rechazada con 409 Conflict', async () => {
    // 1. Preparación de datos
    const { specialtyId, doctorId } = await crearEspecialidadYDoctor();

    const usuarioA = await crearUsuario('PACIENTE');
    const patientAId = await crearFichaPaciente(usuarioA.id);

    const usuarioB = await crearUsuario('PACIENTE');
    const patientBId = await crearFichaPaciente(usuarioB.id);

    // Iniciar sesión con agentes HTTP independientes
    const agentA = request.agent(app.getHttpServer());
    await iniciarSesion(agentA, usuarioA.documento, usuarioA.password);
    const csrfA = await obtenerCsrf(agentA);

    const agentB = request.agent(app.getHttpServer());
    await iniciarSesion(agentB, usuarioB.documento, usuarioB.password);
    const csrfB = await obtenerCsrf(agentB);

    // Cupo objetivo: 11:00 en Lima (UTC-5), múltiplo de 20 min desde 08:00
    const slotObjetivo = generarFechaSlot(3, 11, 0);

    // 2. Disparo simultáneo de ambas peticiones concurrentes
    const [resA, resB] = await Promise.all([
      agentA
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrfA)
        .send({
          patientId: patientAId,
          doctorId,
          specialtyId,
          dateTime: slotObjetivo,
          bookingChannel: 'WEB',
        }),
      agentB
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrfB)
        .send({
          patientId: patientBId,
          doctorId,
          specialtyId,
          dateTime: slotObjetivo,
          bookingChannel: 'WEB',
        }),
    ]);

    // 3. Verificación de resultados HTTP
    const statuses = [resA.status, resB.status];
    expect(statuses).toContain(201);
    expect(statuses).toContain(409);

    const winner = resA.status === 201 ? resA : resB;
    const loser = resA.status === 409 ? resA : resB;

    // Verificar respuesta ganadora (201 Created)
    expect(winner.body).toBeDefined();
    expect(winner.body.id).toBeDefined();
    expect(winner.body.status).toBe('RESERVADA');
    expect(winner.body.code).toBeDefined();
    citasCreadas.push(winner.body.id);

    // Verificar respuesta perdedora (409 Conflict conforme a Problem Details RFC 7807)
    expect(loser.body).toBeDefined();
    expect(loser.body.status).toBe(409);
    expect(loser.body.title ?? loser.body.type).toBeDefined();
    expect(loser.body.detail).toBeDefined();

    // 4. Verificación de persistencia en PostgreSQL: Solo 1 cita en base de datos para ese médico y slot
    const citasEnBd = await db.query(
      `SELECT id, code, patient_id, doctor_id, status FROM appointments WHERE doctor_id = $1 AND date_time = $2`,
      [doctorId, slotObjetivo],
    );
    expect(citasEnBd.rowCount).toBe(1);
    expect(citasEnBd.rows[0].id).toBe(winner.body.id);
    expect(citasEnBd.rows[0].status).toBe('RESERVADA');

    // El paciente registrado en la BD debe coincidir con el ganador de la carrera
    const pacienteGanadorEsperado = resA.status === 201 ? patientAId : patientBId;
    expect(citasEnBd.rows[0].patient_id).toBe(pacienteGanadorEsperado);

    // 5. Verificación de eventos de auditoría inmutables:
    // Debe existir un único registro exitoso APPOINTMENT_BOOKED para la cita persistida
    const auditEvents = await db.query(
      `SELECT id, event_type, actor_user_id, result, resource_id FROM audit_events WHERE resource_id = $1`,
      [winner.body.id],
    );
    expect(auditEvents.rowCount).toBe(1);
    expect(auditEvents.rows[0].event_type).toBe('APPOINTMENT_BOOKED');
    expect(auditEvents.rows[0].result).toBe('SUCCESS');

    // 6. Intento secuencial posterior en el mismo cupo ya ocupado:
    // Debe retornar inmediatamente 409 Conflict y no crear ninguna cita adicional
    const usuarioC = await crearUsuario('PACIENTE');
    const patientCId = await crearFichaPaciente(usuarioC.id);
    const agentC = request.agent(app.getHttpServer());
    await iniciarSesion(agentC, usuarioC.documento, usuarioC.password);
    const csrfC = await obtenerCsrf(agentC);

    const resSecuencial = await agentC
      .post(`${PREFIJO}/appointments`)
      .set('x-csrf-token', csrfC)
      .send({
        patientId: patientCId,
        doctorId,
        specialtyId,
        dateTime: slotObjetivo,
        bookingChannel: 'WEB',
      });

    expect(resSecuencial.status).toBe(409);

    // Confirmar que sigue existiendo exactamente 1 sola cita en la base de datos
    const citasEnBdFinal = await db.query(
      `SELECT COUNT(*)::int as total FROM appointments WHERE doctor_id = $1 AND date_time = $2`,
      [doctorId, slotObjetivo],
    );
    expect(citasEnBdFinal.rows[0].total).toBe(1);

    // 7. Intento de reserva con variación de 30 segundos: debe ser rechazado con 422
    const slotConSegundos = slotObjetivo.replace(':00.000Z', ':30.000Z');
    const resSegundos = await agentC
      .post(`${PREFIJO}/appointments`)
      .set('x-csrf-token', csrfC)
      .send({
        patientId: patientCId,
        doctorId,
        specialtyId,
        dateTime: slotConSegundos,
        bookingChannel: 'WEB',
      });
    expect(resSegundos.status).toBe(422);

    // 8. Intento de reserva con variación de 5 milisegundos: debe ser rechazado con 422
    const slotConMilisegundos = slotObjetivo.replace(':00.000Z', ':00.005Z');
    const resMilisegundos = await agentC
      .post(`${PREFIJO}/appointments`)
      .set('x-csrf-token', csrfC)
      .send({
        patientId: patientCId,
        doctorId,
        specialtyId,
        dateTime: slotConMilisegundos,
        bookingChannel: 'WEB',
      });
    expect(resMilisegundos.status).toBe(422);

    // 9. Intento de reserva del mismo cupo con representación ISO equivalente con offset -05:00:
    // Debe reconocerse como el mismo cupo colisionado y responder con 409 Conflict
    const yyyyMmDd = slotObjetivo.slice(0, 10);
    const fechaLimaStr = `${yyyyMmDd}T11:00:00.000-05:00`;
    const resOffsetEquivalente = await agentC
      .post(`${PREFIJO}/appointments`)
      .set('x-csrf-token', csrfC)
      .send({
        patientId: patientCId,
        doctorId,
        specialtyId,
        dateTime: fechaLimaStr,
        bookingChannel: 'WEB',
      });
    expect(resOffsetEquivalente.status).toBe(409);

    // Confirmar que ninguna de las variaciones generó reservas adicionales en la base de datos
    const citasTotales = await db.query(
      `SELECT COUNT(*)::int as total FROM appointments WHERE doctor_id = $1`,
      [doctorId],
    );
    expect(citasTotales.rows[0].total).toBe(1);
  });
});
