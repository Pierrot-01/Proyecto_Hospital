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

suite('Integración: Autorización de Citas Médicas por Paciente y Vigencia (Hallazgo A01)', () => {
  let app: NestFastifyApplication;
  let db: Client;
  const usuariosCreados: string[] = [];
  const pacientesCreados: string[] = [];
  const representacionesCreadas: string[] = [];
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
    // Limpieza estricta en orden inverso de claves foráneas con logging de advertencias
    for (const citaId of citasCreadas) {
      await db.query('DELETE FROM appointments WHERE id = $1', [citaId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar cita ${citaId}: ${(e as Error).message}`);
      });
    }
    for (const scheduleId of schedulesCreados) {
      await db.query('DELETE FROM doctor_schedules WHERE id = $1', [scheduleId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar horario ${scheduleId}: ${(e as Error).message}`);
      });
    }
    for (const doctorId of doctoresCreados) {
      await db.query('DELETE FROM doctors WHERE id = $1', [doctorId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar doctor ${doctorId}: ${(e as Error).message}`);
      });
    }
    for (const specId of especialidadesCreadas) {
      await db.query('DELETE FROM specialties WHERE id = $1', [specId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar especialidad ${specId}: ${(e as Error).message}`);
      });
    }
    for (const repId of representacionesCreadas) {
      await db.query('DELETE FROM representation_scopes WHERE representation_id = $1', [repId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar alcance de representación ${repId}: ${(e as Error).message}`);
      });
      await db.query('DELETE FROM representations WHERE id = $1', [repId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar representación ${repId}: ${(e as Error).message}`);
      });
    }
    for (const patId of pacientesCreados) {
      await db.query('DELETE FROM patients WHERE id = $1', [patId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar paciente ${patId}: ${(e as Error).message}`);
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
    // Conforme a schema.ts: birth_date es obligatorio
    await db.query(
      `INSERT INTO patients (
         id, user_id, document_type, document_number, first_name, last_name,
         birth_date, created_at, updated_at
       ) VALUES ($1, $2, 'DNI', $3, 'Paciente', 'Integracion', '1992-06-15', now(), now())`,
      [id, userId ?? null, docNumber],
    );
    pacientesCreados.push(id);
    return id;
  }

  async function crearEspecialidadYDoctor(): Promise<{ specialtyId: string; doctorId: string }> {
    const specialtyId = randomUUID();
    const specCode = `ESP-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
    await db.query(
      `INSERT INTO specialties (id, code, name, description, active, created_at, updated_at)
       VALUES ($1, $2, 'Cardiología Integración', 'Especialidad médica para test', true, now(), now())`,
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

    // Horarios habilitados para el médico de 08:00 a 20:00 todos los días
    for (let day = 1; day <= 7; day++) {
      const scheduleId = randomUUID();
      await db.query(
        `INSERT INTO doctor_schedules (
           id, doctor_id, day_of_week, start_time, end_time, slot_duration_minutes,
           consultorio, active, created_at, updated_at
         ) VALUES ($1, $2, $3, '08:00', '20:00', 20, 'Consultorio 101', true, now(), now())`,
        [scheduleId, doctorId, day],
      );
      schedulesCreados.push(scheduleId);
    }

    return { specialtyId, doctorId };
  }

  async function crearRepresentacion(opciones: {
    patientId: string;
    representativeUserId: string;
    status: string;
    scopeCode: 'CITAS' | 'RESULTADOS' | 'DATOS_PERSONALES';
    startsAt: Date | null;
    endsAt: Date | null;
    grantedBy?: string;
  }): Promise<string> {
    const id = randomUUID();
    const revokedAt = opciones.status === 'REVOCADA' ? new Date() : null;
    // Conforme a schema.ts: la columna es granted_by (no granted_by_user_id) y no existe relationship_type
    await db.query(
      `INSERT INTO representations (
         id, patient_id, representative_user_id, status,
         starts_at, ends_at, granted_by, revoked_at, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), now())`,
      [
        id,
        opciones.patientId,
        opciones.representativeUserId,
        opciones.status,
        opciones.startsAt,
        opciones.endsAt,
        opciones.grantedBy ?? opciones.representativeUserId,
        revokedAt,
      ],
    );
    // Conforme a schema.ts: representation_scopes tiene clave primaria compuesta (representation_id, scope_code)
    await db.query(
      `INSERT INTO representation_scopes (representation_id, scope_code)
       VALUES ($1, $2)`,
      [id, opciones.scopeCode],
    );
    representacionesCreadas.push(id);
    return id;
  }

  async function crearCita(
    patientId: string,
    bookedByUserId: string,
    doctorId: string,
    specialtyId: string,
  ): Promise<string> {
    const id = randomUUID();
    const codigo = `CIT-INT-${Math.floor(100_000 + Math.random() * 899_999)}`;
    const fechaHora = new Date(Date.now() + 48 * 3600 * 1000);

    // Conforme a appointments schema.ts: consultorio es obligatorio y la columna es booked_by_user_id
    await db.query(
      `INSERT INTO appointments (
         id, code, patient_id, doctor_id, specialty_id, date_time, status,
         consultorio, booking_channel, booked_by_user_id, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'RESERVADA', 'Consultorio 101', 'WEB', $7, now(), now())`,
      [id, codigo, patientId, doctorId, specialtyId, fechaHora, bookedByUserId],
    );
    citasCreadas.push(id);
    return id;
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

  function generarFechaSlot(diasFuturos = 2, horaHospital = 10, minutoHospital = 0): string {
    const d = new Date();
    d.setDate(d.getDate() + diasFuturos);
    d.setUTCHours(horaHospital + 5, minutoHospital, 0, 0);
    return d.toISOString();
  }

  // ==========================================
  // OPERACIÓN 1: GET /appointments/:id/ticket
  // ==========================================
  describe('GET /appointments/:id/ticket', () => {
    it('permite al paciente titular consultar el ticket de su propia cita médica', async () => {
      const titular = await crearUsuario('PACIENTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, titular.documento, titular.password);

      const res = await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(200);
      expect(res.body.appointmentId).toBe(citaId);
    });

    it('deniega con 404 genérico si un paciente ajeno intenta consultar el ticket de otro paciente (FR-014)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const ajeno = await crearUsuario('PACIENTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId1 = await crearFichaPaciente(titular.id);
      await crearFichaPaciente(ajeno.id);
      const citaId1 = await crearCita(patientId1, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, ajeno.documento, ajeno.password);

      await agent.get(`${PREFIJO}/appointments/${citaId1}/ticket`).expect(404);
    });

    it('permite a un representante legal activo con alcance CITAS y vigencia completa consultar el ticket', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      const res = await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(200);
      expect(res.body.appointmentId).toBe(citaId);
    });

    it('deniega con 404 genérico si la representación tiene startsAt nulo (vigencia incompleta)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'PENDIENTE',
        scopeCode: 'CITAS',
        startsAt: null,
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(404);
    });

    it('deniega con 404 genérico si la representación tiene endsAt nulo (vigencia incompleta)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 3600000),
        endsAt: null,
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(404);
    });

    it('deniega con 404 genérico si la representación está vencida (endsAt < ahora)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 7200000),
        endsAt: new Date(ahora - 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(404);
    });

    it('deniega con 404 genérico si la representación es futura (startsAt > ahora)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora + 3600000),
        endsAt: new Date(ahora + 7200000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(404);
    });

    it('deniega con 404 genérico si la representación tiene estado REVOCADA', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'REVOCADA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(404);
    });

    it('deniega con 404 genérico si la representación solo tiene alcance RESULTADOS y no CITAS', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'RESULTADOS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(404);
    });

    it('deniega con 403 o 404 a un ADMINISTRADOR consultar ticket asistencial sin bypass clínico', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admin = await crearUsuario('ADMINISTRADOR');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admin.documento, admin.password);

      const res = await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`);
      expect([403, 404]).toContain(res.status);
    });

    it('permite a un AGENTE_ADMISION consultar el ticket de cualquier paciente (atención asistencial)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admision = await crearUsuario('AGENTE_ADMISION');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admision.documento, admision.password);

      const res = await agent.get(`${PREFIJO}/appointments/${citaId}/ticket`).expect(200);
      expect(res.body.appointmentId).toBe(citaId);
    });
  });

  // ==========================================
  // OPERACIÓN 2: GET /appointments (Listar)
  // ==========================================
  describe('GET /appointments', () => {
    it('permite al titular listar sus propias citas médicas', async () => {
      const titular = await crearUsuario('PACIENTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, titular.documento, titular.password);

      const res = await agent.get(`${PREFIJO}/appointments`).expect(200);
      expect(res.body.items).toBeDefined();
      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    });

    it('deniega con 404 genérico si un usuario ajeno intenta listar citas indicando patientId ajeno (FR-014)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const ajeno = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titular.id);
      await crearFichaPaciente(ajeno.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, ajeno.documento, ajeno.password);

      await agent.get(`${PREFIJO}/appointments?patientId=${patientId}`).expect(404);
    });

    it('permite a un representante legal activo con alcance CITAS listar citas de su representado', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      const res = await agent.get(`${PREFIJO}/appointments?patientId=${patientId}`).expect(200);
      expect(res.body.items).toBeDefined();
    });

    it('deniega con 404 genérico si el representante tiene vínculo vencido al listar citas', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const patientId = await crearFichaPaciente(titular.id);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 7200000),
        endsAt: new Date(ahora - 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);

      await agent.get(`${PREFIJO}/appointments?patientId=${patientId}`).expect(404);
    });

    it('permite a un AGENTE_ADMISION listar citas de cualquier paciente indicando patientId', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admision = await crearUsuario('AGENTE_ADMISION');
      const patientId = await crearFichaPaciente(titular.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admision.documento, admision.password);

      const res = await agent.get(`${PREFIJO}/appointments?patientId=${patientId}`).expect(200);
      expect(res.body.items).toBeDefined();
    });

    it('deniega con 403 o 404 a un ADMINISTRADOR listar citas asistenciales', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admin = await crearUsuario('ADMINISTRADOR');
      const patientId = await crearFichaPaciente(titular.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admin.documento, admin.password);

      const res = await agent.get(`${PREFIJO}/appointments?patientId=${patientId}`);
      expect([403, 404]).toContain(res.status);
    });
  });

  // ==========================================
  // OPERACIÓN 3: POST /appointments (Reservar)
  // ==========================================
  describe('POST /appointments', () => {
    it('permite al paciente titular reservar una cita médica para sí mismo', async () => {
      const titular = await crearUsuario('PACIENTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, titular.documento, titular.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrf)
        .send({
          patientId,
          doctorId,
          specialtyId,
          dateTime: generarFechaSlot(2, 9, 0),
          bookingChannel: 'WEB',
        })
        .expect(201);

      expect(res.body.id).toBeDefined();
      citasCreadas.push(res.body.id);
    });

    it('deniega con 404/403 si un paciente ajeno intenta reservar para otro paciente sin representación', async () => {
      const titular = await crearUsuario('PACIENTE');
      const ajeno = await crearUsuario('PACIENTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId1 = await crearFichaPaciente(titular.id);
      await crearFichaPaciente(ajeno.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, ajeno.documento, ajeno.password);
      const csrf = await obtenerCsrf(agent);

      await agent
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrf)
        .send({
          patientId: patientId1,
          doctorId,
          specialtyId,
          dateTime: generarFechaSlot(2, 9, 0),
          bookingChannel: 'WEB',
        })
        .expect(404);
    });

    it('permite a un representante legal activo reservar cita para su representado', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrf)
        .send({
          patientId,
          doctorId,
          specialtyId,
          dateTime: generarFechaSlot(2, 9, 20),
          bookingChannel: 'WEB',
        })
        .expect(201);

      expect(res.body.id).toBeDefined();
      citasCreadas.push(res.body.id);
    });

    it('deniega con 404/403 a un representante vencido reservar cita para su representado', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 7200000),
        endsAt: new Date(ahora - 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);
      const csrf = await obtenerCsrf(agent);

      await agent
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrf)
        .send({
          patientId,
          doctorId,
          specialtyId,
          dateTime: generarFechaSlot(2, 9, 20),
          bookingChannel: 'WEB',
        })
        .expect(404);
    });

    it('permite a un AGENTE_ADMISION reservar cita asistencial en ventanilla para cualquier paciente', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admision = await crearUsuario('AGENTE_ADMISION');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admision.documento, admision.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrf)
        .send({
          patientId,
          doctorId,
          specialtyId,
          dateTime: generarFechaSlot(2, 9, 40),
          bookingChannel: 'VENTANILLA',
        })
        .expect(201);

      expect(res.body.id).toBeDefined();
      citasCreadas.push(res.body.id);
    });

    it('deniega con 403 o 404 a un ADMINISTRADOR reservar citas asistenciales', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admin = await crearUsuario('ADMINISTRADOR');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admin.documento, admin.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments`)
        .set('x-csrf-token', csrf)
        .send({
          patientId,
          doctorId,
          specialtyId,
          dateTime: generarFechaSlot(2, 9, 40),
          bookingChannel: 'VENTANILLA',
        });

      expect([403, 404]).toContain(res.status);
    });
  });

  // ==========================================
  // OPERACIÓN 4: POST /appointments/:id/cancel
  // ==========================================
  describe('POST /appointments/:id/cancel', () => {
    it('permite al paciente titular cancelar su propia cita médica', async () => {
      const titular = await crearUsuario('PACIENTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, titular.documento, titular.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments/${citaId}/cancel`)
        .set('x-csrf-token', csrf)
        .send({ reason: 'Motivo particular de cancelación' })
        .expect(200);

      expect(res.body.status).toBe('CANCELADA');
    });

    it('deniega con 404 genérico si un usuario ajeno intenta cancelar la cita de otro paciente (FR-014)', async () => {
      const titular = await crearUsuario('PACIENTE');
      const ajeno = await crearUsuario('PACIENTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      await crearFichaPaciente(ajeno.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, ajeno.documento, ajeno.password);
      const csrf = await obtenerCsrf(agent);

      await agent
        .post(`${PREFIJO}/appointments/${citaId}/cancel`)
        .set('x-csrf-token', csrf)
        .send({ reason: 'Intento indebido de cancelación' })
        .expect(404);
    });

    it('permite a un representante legal activo cancelar cita de su representado', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments/${citaId}/cancel`)
        .set('x-csrf-token', csrf)
        .send({ reason: 'Cancelación solicitada por apoderado' })
        .expect(200);

      expect(res.body.status).toBe('CANCELADA');
    });

    it('deniega con 404 genérico si el representante tiene vínculo vencido al cancelar cita', async () => {
      const titular = await crearUsuario('PACIENTE');
      const rep = await crearUsuario('REPRESENTANTE');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: rep.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS',
        startsAt: new Date(ahora - 7200000),
        endsAt: new Date(ahora - 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, rep.documento, rep.password);
      const csrf = await obtenerCsrf(agent);

      await agent
        .post(`${PREFIJO}/appointments/${citaId}/cancel`)
        .set('x-csrf-token', csrf)
        .send({ reason: 'Intento con representación vencida' })
        .expect(404);
    });

    it('permite a un AGENTE_ADMISION cancelar asistencialmente la cita de cualquier paciente', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admision = await crearUsuario('AGENTE_ADMISION');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admision.documento, admision.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments/${citaId}/cancel`)
        .set('x-csrf-token', csrf)
        .send({ reason: 'Cancelación asistida en ventanilla por admisión' })
        .expect(200);

      expect(['CANCELADA', 'CANCELADA_HOSPITAL']).toContain(res.body.status);
    });

    it('deniega con 403 o 404 a un ADMINISTRADOR cancelar citas asistenciales', async () => {
      const titular = await crearUsuario('PACIENTE');
      const admin = await crearUsuario('ADMINISTRADOR');
      const { specialtyId, doctorId } = await crearEspecialidadYDoctor();
      const patientId = await crearFichaPaciente(titular.id);
      const citaId = await crearCita(patientId, titular.id, doctorId, specialtyId);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, admin.documento, admin.password);
      const csrf = await obtenerCsrf(agent);

      const res = await agent
        .post(`${PREFIJO}/appointments/${citaId}/cancel`)
        .set('x-csrf-token', csrf)
        .send({ reason: 'Intento de cancelación por administrador' });

      expect([403, 404]).toContain(res.status);
    });
  });
});
