import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Client } from 'pg';
import * as argon2 from 'argon2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAppDePrueba } from './helpers/app';
import { conexionAdmin, eliminarUsuario } from './helpers/db';
import { validarAislamientoRedis } from './helpers/redis';
import type { StoragePort } from '../../src/modules/diagnostics/application/ports/storage.port';

const browserE2eActivo =
  process.env.INTEGRATION_TESTS === '1' && process.env.DIAGNOSTICS_BROWSER_TESTS === '1';

const SEED_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\nxref\n0 4\n0000000000 65535 f \n0000000010 00000 n \n0000000060 00000 n \n0000000117 00000 n \ntrailer << /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF\n',
);

describe.skipIf(!browserE2eActivo)(
  'E2E en navegador Chromium (004 → 005 → 006) contra API, PostgreSQL hhrh_test, Redis DB 1 y MinIO reales',
  () => {
    let app: NestFastifyApplication;
    let db: Client;
    let storage: StoragePort;

    const usuariosCreados: string[] = [];
    const pacientesCreados: string[] = [];
    const medicosCreados: string[] = [];
    const especialidadesCreadas: string[] = [];
    const representacionesCreadas: string[] = [];
    const clavesMinioExtra: string[] = [];

    const password = 'ClaveDiagE2E#2026!';
    const docNum = (): string => String(Math.floor(10_000_000 + Math.random() * 89_999_999));

    const labDoc = docNum();
    const imgDoc = docNum();
    const doctorDoc = docNum();
    const patientDoc = docNum();
    const repDoc = docNum();
    const dependentDoc = docNum();

    let labUserId = '';
    let doctorId = '';
    let patientId = '';
    let dependentId = '';
    let repId = '';
    let missingFileResultId = '';
    let conflictStudyId = '';
    let expiredPresignedUrl = '';

    const missingFileExamName = 'Glucosa Archivo Ausente E2E';
    const conflictStudyExamName = 'Perfil Conflicto Version E2E';

    beforeAll(async () => {
      db = conexionAdmin();
      validarAislamientoRedis(process.env.REDIS_URL);
      await db.connect();

      app = await crearAppDePrueba();
      storage = app.get<StoragePort>('StoragePort');

      const hash = await argon2.hash(password, { type: argon2.argon2id });

      const crearUsuario = async (
        documento: string,
        nombres: string,
        apellidos: string,
        roles: string[],
      ): Promise<string> => {
        const id = randomUUID();
        const email = `e2e.${documento}@hospital-las-mercedes.test`;
        await db.query(
          `INSERT INTO users (id, document_type, document_number, first_name, last_name, email, password_hash, status)
           VALUES ($1, 'DNI', $2, $3, $4, $5, $6, 'ACTIVO')`,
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

      labUserId = await crearUsuario(labDoc, 'Lucía', 'Laboratorio', ['LABORATORIO']);
      await crearUsuario(imgDoc, 'Carlos', 'Imágenes', ['IMAGENES']);
      const docUserId = await crearUsuario(doctorDoc, 'Elena', 'Validadora', ['VALIDADOR', 'MEDICO']);
      const patUserId = await crearUsuario(patientDoc, 'Jorge', 'Paciente', ['PACIENTE']);
      const repUserId = await crearUsuario(repDoc, 'María', 'Representante', ['REPRESENTANTE']);

      const specId = randomUUID();
      await db.query(
        `INSERT INTO specialties (id, code, name, description, active) VALUES ($1, $2, 'Patología E2E', 'Especialidad E2E sintética', TRUE)`,
        [specId, `E2E-${randomUUID().slice(0, 6).toUpperCase()}`],
      );
      especialidadesCreadas.push(specId);

      doctorId = randomUUID();
      await db.query(
        `INSERT INTO doctors (id, user_id, specialty_id, cmp_number, active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, TRUE, now(), now())`,
        [doctorId, docUserId, specId, `CMP-${randomUUID().slice(0, 5).toUpperCase()}`],
      );
      medicosCreados.push(doctorId);

      patientId = randomUUID();
      await db.query(
        `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date)
         VALUES ($1, $2, 'DNI', $3, 'Jorge', 'Paciente', '1990-05-12')`,
        [patientId, patUserId, patientDoc],
      );
      pacientesCreados.push(patientId);

      dependentId = randomUUID();
      await db.query(
        `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date, legal_guardian_user_id)
         VALUES ($1, NULL, 'DNI', $2, 'Mateo', 'Dependiente', '2018-09-20', $3)`,
        [dependentId, dependentDoc, repUserId],
      );
      pacientesCreados.push(dependentId);

      repId = randomUUID();
      await db.query(
        `INSERT INTO representations (id, patient_id, representative_user_id, status, starts_at, ends_at, requested_by, granted_by, verification_reference, verification_source)
         VALUES ($1, $2, $3, 'ACTIVA', now() - interval '1 day', now() + interval '30 days', $3, $3, 'Constancia E2E sintética', 'ADMISION_PRESENCIAL')`,
        [repId, dependentId, repUserId],
      );
      await db.query(
        `INSERT INTO representation_scopes (representation_id, scope_code) VALUES ($1, 'RESULTADOS')`,
        [repId],
      );
      representacionesCreadas.push(repId);

      // Sembrar estudio VALIDADO cuyo objeto físico en MinIO NO existe (para probar 404 real en UI)
      missingFileResultId = randomUUID();
      const seedHash = createHash('sha256').update(SEED_PDF).digest('hex');
      await db.query(
        `INSERT INTO diagnostic_results (
           id, patient_id, service_type, area_or_modality, exam_code, exam_name,
           status, uploaded_by_user_id, report_file_key, report_file_name, report_mime_type,
           report_size_bytes, report_hash_sha256, validated_by_doctor_id, validated_at,
           hmac_signature, qr_payload, version
         ) VALUES (
           $1, $2, 'LABORATORIO', 'Bioquímica', 'GLU-404', $3,
           'VALIDADO', $4, $5, 'ausente.pdf', 'application/pdf',
           $6, $7, $8, now(), repeat('a', 64), 'HHRH|DOC|missing', 2
         )`,
        [
          missingFileResultId,
          patientId,
          missingFileExamName,
          labUserId,
          `lab/${patientId}/missing-${missingFileResultId}.pdf`,
          SEED_PDF.byteLength,
          seedHash,
          doctorId,
        ],
      );

      // Sembrar estudio PENDIENTE_VALIDACION (v1) con archivo real en MinIO para probar conflicto 409 en UI
      conflictStudyId = randomUUID();
      const conflictKey = `lab/${patientId}/conflict-${conflictStudyId}.pdf`;
      await storage.uploadFile(conflictKey, SEED_PDF, 'application/pdf');
      clavesMinioExtra.push(conflictKey);
      await db.query(
        `INSERT INTO diagnostic_results (
           id, patient_id, service_type, area_or_modality, exam_code, exam_name,
           status, uploaded_by_user_id, report_file_key, report_file_name, report_mime_type,
           report_size_bytes, report_hash_sha256, version
         ) VALUES (
           $1, $2, 'LABORATORIO', 'Bioquímica', 'CONF-409', $3,
           'PENDIENTE_VALIDACION', $4, $5, 'conflicto-v1.pdf', 'application/pdf',
           $6, $7, 1
         )`,
        [
          conflictStudyId,
          patientId,
          conflictStudyExamName,
          labUserId,
          conflictKey,
          SEED_PDF.byteLength,
          seedHash,
        ],
      );

      // Generar URL prefirmada con TTL=1s y esperar a que venza para verificar 403 real contra MinIO
      expiredPresignedUrl = await storage.generatePresignedDownloadUrl(conflictKey, 1);
      await new Promise((r) => setTimeout(r, 1500));
    }, 60_000);

    afterAll(async () => {
      try {
        const resultados = await db.query<{ id: string; report_file_key: string }>(
          `SELECT id, report_file_key FROM diagnostic_results WHERE patient_id = ANY($1::uuid[])`,
          [[patientId, dependentId].filter(Boolean)],
        );
        const resultIds = resultados.rows.map((r) => r.id);
        if (resultIds.length > 0) {
          const assets = await db.query<{ file_key: string }>(
            `SELECT file_key FROM diagnostic_study_assets WHERE result_id = ANY($1::uuid[])`,
            [resultIds],
          );
          for (const a of assets.rows) {
            try {
              await storage.deleteFile(a.file_key);
            } catch (err) {
              console.warn('[cleanup-warning] No se pudo eliminar asset MinIO:', err);
            }
          }
          for (const r of resultados.rows) {
            try {
              await storage.deleteFile(r.report_file_key);
            } catch (err) {
              console.warn('[cleanup-warning] No se pudo eliminar PDF MinIO:', err);
            }
          }
          await db.query(`DELETE FROM diagnostic_study_assets WHERE result_id = ANY($1::uuid[])`, [
            resultIds,
          ]);
          await db.query(`DELETE FROM diagnostic_results WHERE id = ANY($1::uuid[])`, [resultIds]);
        }

        for (const k of clavesMinioExtra) {
          try {
            await storage.deleteFile(k);
          } catch {
            // ya eliminado en el bucle anterior si seguía referenciado
          }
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
        if (medicosCreados.length > 0) {
          await db.query(`DELETE FROM doctors WHERE id = ANY($1::uuid[])`, [medicosCreados]);
        }
        if (especialidadesCreadas.length > 0) {
          await db.query(`DELETE FROM specialties WHERE id = ANY($1::uuid[])`, [
            especialidadesCreadas,
          ]);
        }
        if (pacientesCreados.length > 0) {
          await db.query(`DELETE FROM patients WHERE id = ANY($1::uuid[])`, [pacientesCreados]);
        }
        for (const uid of usuariosCreados) {
          await eliminarUsuario(db, uid);
        }
      } catch (err) {
        console.warn('[cleanup-warning] Error limpiando recursos E2E:', err);
      } finally {
        await app?.close();
        await db?.end();
      }
    });

    it('ejecuta el circuito completo 004 → 005 → 006 en Chromium con descarga verificada por bytes/SHA-256, motivo previo, Canvas 2:1, 409, 404, 403 vencido y revocación', async () => {
      await app.listen(0, '127.0.0.1');
      const apiUrl = await app.getUrl();
      const webDir = resolve(process.cwd(), '../web');
      const webRequire = createRequire(resolve(webDir, 'package.json'));

      const seed = {
        password,
        labDoc,
        imgDoc,
        doctorDoc,
        patientDoc,
        patientId,
        representativeDoc: repDoc,
        dependentDoc,
        dependentId,
        representationId: repId,
        missingFileResultId,
        missingFileExamName,
        conflictStudyExamName,
        conflictStudyId,
        expiredPresignedUrl,
      };

      try {
        const result = await promisify(execFile)(
          process.execPath,
          [webRequire.resolve('@playwright/test/cli'), 'test', 'diagnostics-workflow.spec.ts'],
          {
            cwd: webDir,
            timeout: 180_000,
            env: {
              ...process.env,
              E2E_API_TARGET: apiUrl,
              E2E_DIAGNOSTICS_SEED_JSON: JSON.stringify(seed),
            },
          },
        );
        expect(result.stdout).toContain('1 passed');
      } catch (error) {
        const failure = error as { stdout?: string; stderr?: string };
        throw new Error(`${failure.stdout ?? ''}\n${failure.stderr ?? ''}`);
      }
    }, 240_000);
  },
);
