import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { Client } from 'pg';
import * as argon2 from 'argon2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba } from './helpers/app';
import { conexionAdmin, eliminarUsuario } from './helpers/db';
import { validarAislamientoRedis } from './helpers/redis';

const adminBrowserActivo =
  process.env.INTEGRATION_TESTS === '1' && process.env.ADMIN_BROWSER_TESTS === '1';

function proximoLunesIso(): string {
  const hoy = new Date();
  const base = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + 3));
  while (base.getUTCDay() !== 1) {
    base.setUTCDate(base.getUTCDate() + 1);
  }
  return base.toISOString().slice(0, 10);
}

describe.skipIf(!adminBrowserActivo)(
  'E2E Chromium (001 US5, 003 Programación, Representaciones, Auditoría y Datos Reales de Paciente en Citas)',
  () => {
    let app: NestFastifyApplication;
    let db: Client;

    const usuariosCreados: string[] = [];
    const pacientesCreados: string[] = [];
    const representacionesCreadas: string[] = [];
    const especialidadesCreadas: string[] = [];
    const medicosCreados: string[] = [];
    const citasCreadas: string[] = [];
    const otrosAdminsPausados: string[] = [];

    const password = 'ClaveAdminE2E#2026!';
    const docNum = (): string => String(Math.floor(10_000_000 + Math.random() * 89_999_999));

    const adminDoc = docNum();
    const admisionDoc = docNum();
    const auditorDoc = docNum();
    const patientDoc = docNum();
    const otherPatientDoc = docNum();
    const dependentDoc = docNum();
    const newUserDoc = docNum();
    const newUserEmail = `sofia.e2e.${newUserDoc}@hospital-las-mercedes.test`;
    const targetDoc = docNum();
    const newSpecCode = `DERM${randomUUID().slice(0, 4).toUpperCase()}`;
    const freshDoctorCmp = `CMP-${randomUUID().slice(0, 5).toUpperCase()}`;
    const nextMonday = proximoLunesIso();

    let doctorUserId = '';
    let freshDoctorUserId = '';
    let patientId = '';
    let dependentId = '';
    let otherPatientId = '';

    beforeAll(async () => {
      db = conexionAdmin();
      validarAislamientoRedis(process.env.REDIS_URL);
      await db.connect();

      app = await crearAppDePrueba();
      const hash = await argon2.hash(password, { type: argon2.argon2id });

      // Pausar temporalmente otros administradores activos en hhrh_test para verificar protección atómica del último administrador
      const otrosAdmins = await db.query<{ id: string }>(
        `SELECT u.id
         FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.id
         WHERE ur.role_code = 'ADMINISTRADOR' AND u.status = 'ACTIVO'`,
      );
      for (const row of otrosAdmins.rows) {
        otrosAdminsPausados.push(row.id);
      }
      if (otrosAdminsPausados.length > 0) {
        await db.query(`UPDATE users SET status = 'INACTIVO' WHERE id = ANY($1::uuid[])`, [
          otrosAdminsPausados,
        ]);
      }

      const crearUsuario = async (
        documento: string,
        nombres: string,
        apellidos: string,
        roles: string[],
      ): Promise<string> => {
        const id = randomUUID();
        const email = `adm-e2e.${documento}@hospital-las-mercedes.test`;
        await db.query(
          `INSERT INTO users (id, document_type, document_number, first_name, last_name, email, password_hash, password_changed_at, status)
           VALUES ($1, 'DNI', $2, $3, $4, $5, $6, now(), 'ACTIVO')`,
          [id, documento, nombres, apellidos, email, hash],
        );
        for (const r of roles) {
          await db.query(
            `INSERT INTO user_roles (user_id, role_code) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [id, r],
          );
        }
        usuariosCreados.push(id);
        return id;
      };

      const adminId = await crearUsuario(adminDoc, 'Rosa', 'Administradora', ['ADMINISTRADOR']);
      await crearUsuario(admisionDoc, 'Luis', 'Admisión', ['AGENTE_ADMISION']);
      const auditorId = await crearUsuario(auditorDoc, 'Pedro', 'Auditor', ['AUDITOR']);
      const patUserId = await crearUsuario(patientDoc, 'Carmen', 'Quispe', ['PACIENTE', 'REPRESENTANTE']);
      const otherUserId = await crearUsuario(otherPatientDoc, 'Raúl', 'Ajeno', ['PACIENTE']);
      await crearUsuario(targetDoc, 'Mateo', 'ObjetivoE2E', ['LABORATORIO']);
      doctorUserId = await crearUsuario(docNum(), 'Andrés', 'Médico', ['MEDICO']);
      freshDoctorUserId = await crearUsuario(docNum(), 'Elena', 'Cardióloga', ['MEDICO']);

      await db.query(
        `INSERT INTO auditor_scopes (id, auditor_user_id, scope_type, scope_ref, granted_by)
         VALUES ($1, $2, 'MODULE', 'USER', $3)`,
        [randomUUID(), auditorId, adminId],
      );

      patientId = randomUUID();
      await db.query(
        `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date)
         VALUES ($1, $2, 'DNI', $3, 'Carmen', 'Quispe', '1989-03-10')`,
        [patientId, patUserId, patientDoc],
      );
      pacientesCreados.push(patientId);

      otherPatientId = randomUUID();
      await db.query(
        `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date)
         VALUES ($1, $2, 'DNI', $3, 'Raúl', 'Ajeno', '1991-07-11')`,
        [otherPatientId, otherUserId, otherPatientDoc],
      );
      pacientesCreados.push(otherPatientId);

      dependentId = randomUUID();
      await db.query(
        `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date, legal_guardian_user_id)
         VALUES ($1, NULL, 'DNI', $2, 'Lucas', 'Quispe', '2018-06-15', $3)`,
        [dependentId, dependentDoc, patUserId],
      );
      pacientesCreados.push(dependentId);

      // Representación PENDIENTE para aprobar desde UI de Admisión
      const pendingRepId = randomUUID();
      await db.query(
        `INSERT INTO representations (id, patient_id, representative_user_id, status, starts_at, ends_at, requested_by)
         VALUES ($1, $2, $3, 'PENDIENTE', now() - interval '1 day', now() + interval '60 days', $3)`,
        [pendingRepId, dependentId, patUserId],
      );
      await db.query(
        `INSERT INTO representation_scopes (representation_id, scope_code) VALUES ($1, 'CITAS')`,
        [pendingRepId],
      );
      representacionesCreadas.push(pendingRepId);

      // Sembrar 1 cita para titular y 1 para dependiente + 1 para ajeno (para verificar datos reales sin filtraciones)
      const specId = randomUUID();
      await db.query(
        `INSERT INTO specialties (id, code, name, description, active) VALUES ($1, $2, 'Medicina Interna E2E', 'Desc E2E', TRUE)`,
        [specId, `MI-${randomUUID().slice(0, 5).toUpperCase()}`],
      );
      especialidadesCreadas.push(specId);

      const doctorId = randomUUID();
      await db.query(
        `INSERT INTO doctors (id, user_id, specialty_id, cmp_number, active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, TRUE, now(), now())`,
        [doctorId, doctorUserId, specId, `CMP-${randomUUID().slice(0, 5).toUpperCase()}`],
      );
      medicosCreados.push(doctorId);

      for (const [idx, pid] of [patientId, dependentId, otherPatientId].entries()) {
        const citaId = randomUUID();
        await db.query(
          `INSERT INTO appointments (id, code, patient_id, doctor_id, specialty_id, date_time, status, consultorio, booking_channel, booked_by_user_id)
           VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' days')::interval, 'RESERVADA', 'Consultorio 202', 'WEB', $7)`,
          [citaId, `HHRH-E2E-${idx}-${randomUUID().slice(0, 4)}`, pid, doctorId, specId, idx + 3, patUserId],
        );
        citasCreadas.push(citaId);
      }
    }, 60_000);

    afterAll(async () => {
      try {
        if (otrosAdminsPausados.length > 0) {
          await db.query(`UPDATE users SET status = 'ACTIVO' WHERE id = ANY($1::uuid[])`, [
            otrosAdminsPausados,
          ]);
        }
        if (citasCreadas.length > 0) {
          await db.query(`DELETE FROM appointments WHERE id = ANY($1::uuid[])`, [citasCreadas]);
        }
        const docsFresh = await db.query<{ id: string }>(
          `SELECT id FROM doctors WHERE user_id = $1`,
          [freshDoctorUserId],
        );
        const allDoctorIds = [...medicosCreados, ...docsFresh.rows.map((r) => r.id)];
        if (allDoctorIds.length > 0) {
          await db.query(`DELETE FROM doctor_schedule_blocks WHERE doctor_id = ANY($1::uuid[])`, [
            allDoctorIds,
          ]);
          await db.query(`DELETE FROM doctor_schedules WHERE doctor_id = ANY($1::uuid[])`, [
            allDoctorIds,
          ]);
          await db.query(`DELETE FROM doctors WHERE id = ANY($1::uuid[])`, [allDoctorIds]);
        }
        await db.query(`DELETE FROM specialties WHERE code = $1`, [newSpecCode]);
        if (especialidadesCreadas.length > 0) {
          await db.query(`DELETE FROM specialties WHERE id = ANY($1::uuid[])`, [
            especialidadesCreadas,
          ]);
        }
        if (representacionesCreadas.length > 0) {
          await db.query(
            `DELETE FROM representation_scopes WHERE representation_id = ANY($1::uuid[])`,
            [representacionesCreadas],
          );
          await db.query(`DELETE FROM representations WHERE id = ANY($1::uuid[])`, [
            representacionesCreadas,
          ]);
        }
        if (pacientesCreados.length > 0) {
          await db.query(`DELETE FROM patients WHERE id = ANY($1::uuid[])`, [pacientesCreados]);
        }
        const extraUser = await db.query<{ id: string }>(
          `SELECT id FROM users WHERE document_number = $1`,
          [newUserDoc],
        );
        for (const row of extraUser.rows) {
          await eliminarUsuario(db, row.id);
        }
        for (const uid of usuariosCreados) {
          await db.query(`DELETE FROM auditor_scopes WHERE auditor_user_id = $1`, [uid]);
          await eliminarUsuario(db, uid);
        }
      } catch (err) {
        console.warn('[cleanup-warning] Error limpiando recursos admin E2E:', err);
      } finally {
        await app?.close();
        await db?.end();
      }
    });

    it('verifica pantallas 001 US5, 003, Representaciones y Auditoría en Chromium y datos reales de paciente en citas sin filtraciones', async () => {
      await app.listen(0, '127.0.0.1');
      const apiUrl = await app.getUrl();
      const webDir = resolve(process.cwd(), '../web');
      const webRequire = createRequire(resolve(webDir, 'package.json'));

      const seed = {
        password,
        adminDoc,
        admisionDoc,
        auditorDoc,
        patientDoc,
        newUserDoc,
        newUserEmail,
        targetDoc,
        newSpecCode,
        freshDoctorUserId,
        freshDoctorCmp,
        nextMonday,
      };

      try {
        const result = await promisify(execFile)(
          process.execPath,
          [
            webRequire.resolve('@playwright/test/cli'),
            'test',
            'admin-audit-representations.spec.ts',
          ],
          {
            cwd: webDir,
            timeout: 210_000,
            env: {
              ...process.env,
              E2E_API_TARGET: apiUrl,
              E2E_ADMIN_SEED_JSON: JSON.stringify(seed),
            },
          },
        );
        expect(result.stdout).toContain('1 passed');
      } catch (error) {
        const failure = error as { stdout?: string; stderr?: string };
        throw new Error(`${failure.stdout ?? ''}\n${failure.stderr ?? ''}`);
      }

      // Verificar H-AUD-07: citas del titular y del representado (ya aprobada en Chromium) devuelven datos reales, sin filtración del paciente ajeno
      const patAgent = request.agent(app.getHttpServer());
      const csrf = String((await patAgent.get('/api/v1/auth/csrf').expect(200)).body.csrfToken);
      await patAgent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ documentType: 'DNI', documentNumber: patientDoc, password })
        .expect(200);

      const propias = await patAgent.get('/api/v1/appointments').expect(200);
      expect(propias.body.items).toHaveLength(1);
      expect(propias.body.items[0].patientName).toBe('Carmen Quispe');
      expect(propias.body.items[0].patientDocument).toBe(`DNI ${patientDoc}`);

      const delRepresentado = await patAgent
        .get(`/api/v1/appointments?patientId=${dependentId}`)
        .expect(200);
      expect(delRepresentado.body.items).toHaveLength(1);
      expect(delRepresentado.body.items[0].patientName).toBe('Lucas Quispe');
      expect(delRepresentado.body.items[0].patientDocument).toBe(`DNI ${dependentDoc}`);

      // Paciente ajeno denegado (404 genérico FR-014, cero filtración)
      await patAgent.get(`/api/v1/appointments?patientId=${otherPatientId}`).expect(404);
    }, 270_000);
  },
);
