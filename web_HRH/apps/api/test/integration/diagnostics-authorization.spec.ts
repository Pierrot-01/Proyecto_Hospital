import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Client as MinioClient } from 'minio';
import type { Client as PgClient } from 'pg';
import request from 'supertest';
import { createHash, randomUUID } from 'node:crypto';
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
import { MINIO } from '../../src/shared/storage/minio.module';
import type { MinioStorageAdapter } from '../../src/modules/diagnostics/infrastructure/storage/minio-storage.adapter';

const suite = integracionActiva ? describe : describe.skip;

suite('Integración: Autorización Clínica de Resultados de Diagnóstico (Hallazgo 5)', () => {
  let app: NestFastifyApplication;
  let db: PgClient;
  let minioClient: MinioClient;
  let diagnosticsStorage: MinioStorageAdapter;

  const BUCKET_DIAGNOSTICS = 'hospital-diagnostics';

  const usuariosCreados: string[] = [];
  const pacientesCreados: string[] = [];
  const especialidadesCreadas: string[] = [];
  const doctoresCreados: string[] = [];
  const representacionesCreadas: string[] = [];
  const resultadosCreados: string[] = [];
  const objetosMinioCreados: string[] = [];

  beforeAll(async () => {
    app = await crearAppDePrueba();
    db = conexionAdmin();
    await db.connect();
    minioClient = app.get<MinioClient>(MINIO);
    diagnosticsStorage = app.get<MinioStorageAdapter>('StoragePort');
    await diagnosticsStorage.ensureBucket();
  });

  afterAll(async () => {
    // 1. Limpieza estricta de objetos en MinIO con reporte de advertencias
    for (const key of objetosMinioCreados) {
      await minioClient.removeObject(BUCKET_DIAGNOSTICS, key).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar objeto MinIO ${key}: ${(e as Error).message}`);
      });
    }
    // 2. Limpieza estricta en PostgreSQL en orden inverso de dependencias con reporte de advertencias
    for (const id of resultadosCreados) {
      await db.query('DELETE FROM diagnostic_study_assets WHERE result_id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar asset ${id}: ${(e as Error).message}`);
      });
      await db.query('DELETE FROM diagnostic_results WHERE id = $1', [id]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar resultado diagnóstico ${id}: ${(e as Error).message}`);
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
    for (const doctorId of doctoresCreados) {
      await db.query('DELETE FROM doctor_schedules WHERE doctor_id = $1', [doctorId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar horario médico ${doctorId}: ${(e as Error).message}`);
      });
      await db.query('DELETE FROM doctors WHERE id = $1', [doctorId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar médico ${doctorId}: ${(e as Error).message}`);
      });
    }
    for (const specId of especialidadesCreadas) {
      await db.query('DELETE FROM specialties WHERE id = $1', [specId]).catch((e) => {
        console.warn(`[cleanup-warning] No se pudo limpiar especialidad ${specId}: ${(e as Error).message}`);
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
       ) VALUES ($1, $2, 'DNI', $3, 'Paciente', 'Diagnostico', '1991-03-20', now(), now())`,
      [id, userId ?? null, docNumber],
    );
    pacientesCreados.push(id);
    return id;
  }

  async function crearMedicoValidador(): Promise<{ doctorId: string; userId: string }> {
    const specialtyId = randomUUID();
    const specCode = `DIAG-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
    await db.query(
      `INSERT INTO specialties (id, code, name, description, active, created_at, updated_at)
       VALUES ($1, $2, 'Patología Clínica', 'Especialidad diagnósticos', true, now(), now())`,
      [specialtyId, specCode],
    );
    especialidadesCreadas.push(specialtyId);

    const docUser = await crearUsuario('VALIDADOR');
    const doctorId = randomUUID();
    const cmp = `CMP-${Math.floor(10000 + Math.random() * 90000)}`;
    await db.query(
      `INSERT INTO doctors (id, user_id, specialty_id, cmp_number, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, true, now(), now())`,
      [doctorId, docUser.id, specialtyId, cmp],
    );
    doctoresCreados.push(doctorId);
    return { doctorId, userId: docUser.id };
  }

  async function crearRepresentacion(opciones: {
    patientId: string;
    representativeUserId: string;
    status: string;
    scopeCode: 'CITAS' | 'RESULTADOS' | 'DATOS_PERSONALES';
    startsAt: Date | null;
    endsAt: Date | null;
  }): Promise<string> {
    const id = randomUUID();
    const revokedAt = opciones.status === 'REVOCADA' ? new Date() : null;
    await db.query(
      `INSERT INTO representations (
         id, patient_id, representative_user_id, status,
         starts_at, ends_at, granted_by, revoked_at,
         created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $3, $7, now(), now())`,
      [
        id,
        opciones.patientId,
        opciones.representativeUserId,
        opciones.status,
        opciones.startsAt,
        opciones.endsAt,
        revokedAt,
      ],
    );
    await db.query(
      `INSERT INTO representation_scopes (representation_id, scope_code)
       VALUES ($1, $2)`,
      [id, opciones.scopeCode],
    );
    representacionesCreadas.push(id);
    return id;
  }

  async function subirArchivoMinio(nombre: string, contenido: Buffer, mimeType = 'application/pdf'): Promise<string> {
    const key = `reports/${randomUUID()}-${nombre}`;
    await diagnosticsStorage.uploadFile(key, contenido, mimeType);
    objetosMinioCreados.push(key);
    return key;
  }

  async function crearResultadoDiagnostico(opciones: {
    patientId: string;
    uploadedByUserId: string;
    validatedByDoctorId?: string | null;
    status: 'PENDIENTE_VALIDACION' | 'VALIDADO' | 'RECHAZADO';
    serviceType?: 'LABORATORIO' | 'IMAGENES';
  }): Promise<{ id: string; fileKey: string; fileContent: Buffer }> {
    const id = randomUUID();
    const content = Buffer.from(`INFORME CLINICO DIAGNOSTICO - ID ${id}`);
    const hash = createHash('sha256').update(content).digest('hex');
    const fileKey = await subirArchivoMinio(`informe-${id}.pdf`, content, 'application/pdf');

    const validatedAt = opciones.status === 'VALIDADO' ? new Date() : null;
    const hmac = opciones.status === 'VALIDADO' ? 'hmac-sha256-test-signature' : null;

    await db.query(
      `INSERT INTO diagnostic_results (
         id, patient_id, service_type, area_or_modality, exam_code, exam_name,
         status, uploaded_by_user_id, report_file_key, report_file_name,
         report_mime_type, report_size_bytes, report_hash_sha256,
         validated_by_doctor_id, validated_at, hmac_signature, created_at, updated_at
       ) VALUES ($1, $2, $3, 'BIOQUIMICA', 'HEM-001', 'Hemograma Completo Automatizado',
                 $4, $5, $6, 'informe.pdf', 'application/pdf', $7, $8, $9, $10, $11, now(), now())`,
      [
        id,
        opciones.patientId,
        opciones.serviceType ?? 'LABORATORIO',
        opciones.status,
        opciones.uploadedByUserId,
        fileKey,
        content.length,
        hash,
        opciones.validatedByDoctorId ?? null,
        validatedAt,
        hmac,
      ],
    );
    resultadosCreados.push(id);
    return { id, fileKey, fileContent: content };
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

  describe('GET /diagnostics/results/patient/:patientId', () => {
    it('permite al paciente titular consultar la lista de sus resultados validados', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const validador = await crearMedicoValidador();

      // Resultado 1: VALIDADO
      await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        validatedByDoctorId: validador.doctorId,
        status: 'VALIDADO',
      });

      // Resultado 2: PENDIENTE_VALIDACION (no debe listarse al paciente)
      await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        status: 'PENDIENTE_VALIDACION',
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, titularUser.documento, titularUser.password);

      const res = await agent
        .get(`${PREFIJO}/diagnostics/results/patient/${patientId}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(2);

      interface ResultadoDto {
        status: string;
        canDownload: boolean;
        displayStatus: string;
      }

      const validado = (res.body as ResultadoDto[]).find((item) => item.status === 'VALIDADO');
      expect(validado).toBeDefined();
      expect(validado?.canDownload).toBe(true);
      expect(validado?.displayStatus).toBe('Publicado y Disponible');

      const pendiente = (res.body as ResultadoDto[]).find((item) => item.status === 'PENDIENTE_VALIDACION');
      expect(pendiente).toBeDefined();
      expect(pendiente?.canDownload).toBe(false);
      expect(pendiente?.displayStatus).toBe('En proceso de validación médica');
    });

    it('deniega con 403 Forbidden a un paciente ajeno intentar listar los resultados de otro paciente', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const ajenoUser = await crearUsuario('PACIENTE');
      await crearFichaPaciente(ajenoUser.id);

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, ajenoUser.documento, ajenoUser.password);

      const res = await agent
        .get(`${PREFIJO}/diagnostics/results/patient/${patientId}`)
        .expect(403);

      expect(res.body.status).toBe(403);
    });

    it('permite a un representante legal activo con alcance RESULTADOS consultar los resultados del representado', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const repUser = await crearUsuario('REPRESENTANTE');
      const validador = await crearMedicoValidador();

      await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        validatedByDoctorId: validador.doctorId,
        status: 'VALIDADO',
      });

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: repUser.id,
        status: 'ACTIVA',
        scopeCode: 'RESULTADOS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, repUser.documento, repUser.password);

      const res = await agent
        .get(`${PREFIJO}/diagnostics/results/patient/${patientId}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(1);
    });

    it('deniega con 403 Forbidden a un representante con alcance únicamente CITAS acceder a resultados', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const repUser = await crearUsuario('REPRESENTANTE');

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: repUser.id,
        status: 'ACTIVA',
        scopeCode: 'CITAS', // Solo CITAS, sin RESULTADOS
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, repUser.documento, repUser.password);

      await agent
        .get(`${PREFIJO}/diagnostics/results/patient/${patientId}`)
        .expect(403);
    });

    it('deniega con 403 Forbidden a un representante con vínculo RESULTADOS vencido o revocado', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const repVencido = await crearUsuario('REPRESENTANTE');
      const repRevocado = await crearUsuario('REPRESENTANTE');

      const ahora = Date.now();
      // Vencido
      await crearRepresentacion({
        patientId,
        representativeUserId: repVencido.id,
        status: 'ACTIVA',
        scopeCode: 'RESULTADOS',
        startsAt: new Date(ahora - 7200000),
        endsAt: new Date(ahora - 3600000),
      });

      // Revocado
      await crearRepresentacion({
        patientId,
        representativeUserId: repRevocado.id,
        status: 'REVOCADA',
        scopeCode: 'RESULTADOS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agentVencido = request.agent(app.getHttpServer());
      await iniciarSesion(agentVencido, repVencido.documento, repVencido.password);
      await agentVencido
        .get(`${PREFIJO}/diagnostics/results/patient/${patientId}`)
        .expect(403);

      const agentRevocado = request.agent(app.getHttpServer());
      await iniciarSesion(agentRevocado, repRevocado.documento, repRevocado.password);
      await agentRevocado
        .get(`${PREFIJO}/diagnostics/results/patient/${patientId}`)
        .expect(403);
    });
  });

  describe('GET /diagnostics/results/:id/download', () => {
    it('permite al paciente titular generar URL prefirmada y descargar su informe validado desde MinIO', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const validador = await crearMedicoValidador();

      const { id, fileContent } = await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        validatedByDoctorId: validador.doctorId,
        status: 'VALIDADO',
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, titularUser.documento, titularUser.password);

      const res = await agent
        .get(`${PREFIJO}/diagnostics/results/${id}/download`)
        .expect(200);

      expect(res.body.resultId).toBe(id);
      expect(res.body.downloadUrl).toBeDefined();
      expect(res.body.expiresInSeconds).toBe(900);

      // Verificar descarga real del objeto binario en MinIO a través de la URL prefirmada
      const fetchRes = await fetch(res.body.downloadUrl);
      expect(fetchRes.status).toBe(200);
      const downloadedBuffer = Buffer.from(await fetchRes.arrayBuffer());
      expect(downloadedBuffer.equals(fileContent)).toBe(true);
    });

    it('deniega con 403 Forbidden a un tercero no autorizado descargar el informe', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const ajenoUser = await crearUsuario('PACIENTE');
      await crearFichaPaciente(ajenoUser.id);
      const validador = await crearMedicoValidador();

      const { id } = await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        validatedByDoctorId: validador.doctorId,
        status: 'VALIDADO',
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, ajenoUser.documento, ajenoUser.password);

      await agent
        .get(`${PREFIJO}/diagnostics/results/${id}/download`)
        .expect(403);
    });

    it('permite a un representante legal activo con alcance RESULTADOS descargar el informe validado', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const repUser = await crearUsuario('REPRESENTANTE');
      const validador = await crearMedicoValidador();

      const { id, fileContent } = await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        validatedByDoctorId: validador.doctorId,
        status: 'VALIDADO',
      });

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: repUser.id,
        status: 'ACTIVA',
        scopeCode: 'RESULTADOS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, repUser.documento, repUser.password);

      const res = await agent
        .get(`${PREFIJO}/diagnostics/results/${id}/download`)
        .expect(200);

      expect(res.body.downloadUrl).toBeDefined();

      const fetchRes = await fetch(res.body.downloadUrl);
      expect(fetchRes.status).toBe(200);
      const downloadedBuffer = Buffer.from(await fetchRes.arrayBuffer());
      expect(downloadedBuffer.equals(fileContent)).toBe(true);
    });

    it('deniega con 403 Forbidden la descarga de un resultado no entregable (en estado PENDIENTE_VALIDACION)', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const validador = await crearMedicoValidador();

      const { id } = await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        status: 'PENDIENTE_VALIDACION',
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, titularUser.documento, titularUser.password);

      const res = await agent
        .get(`${PREFIJO}/diagnostics/results/${id}/download`)
        .expect(403);

      expect(res.body.detail).toContain('validación facultativa');
    });

    it('deniega con 403 Forbidden la descarga a un representante si el resultado está RECHAZADO', async () => {
      const titularUser = await crearUsuario('PACIENTE');
      const patientId = await crearFichaPaciente(titularUser.id);
      const repUser = await crearUsuario('REPRESENTANTE');
      const validador = await crearMedicoValidador();

      const { id } = await crearResultadoDiagnostico({
        patientId,
        uploadedByUserId: validador.userId,
        status: 'RECHAZADO',
      });

      const ahora = Date.now();
      await crearRepresentacion({
        patientId,
        representativeUserId: repUser.id,
        status: 'ACTIVA',
        scopeCode: 'RESULTADOS',
        startsAt: new Date(ahora - 3600000),
        endsAt: new Date(ahora + 3600000),
      });

      const agent = request.agent(app.getHttpServer());
      await iniciarSesion(agent, repUser.documento, repUser.password);

      await agent
        .get(`${PREFIJO}/diagnostics/results/${id}/download`)
        .expect(403);
    });
  });
});
