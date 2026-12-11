import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Client as MinioClient } from 'minio';
import type { Transporter } from 'nodemailer';
import type { Client as PgClient } from 'pg';
import request from 'supertest';
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ESPECIALIDAD_INFORMANTE_POR_SERVICIO } from '@hhrh/contracts';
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
import type { Env } from '../../src/shared/config/env.schema';
import {
  OUTBOX_REPOSITORY,
  PACIENTE_PORT,
  REPRESENTACION_REPOSITORY,
  USUARIO_REPOSITORY,
} from '../../src/modules/identity/application/ports/tokens';
import type { OutboxRepository } from '../../src/modules/identity/application/ports/outbox.repository';
import type { PacientePort } from '../../src/modules/identity/application/ports/paciente.port';
import type { UsuarioRepository } from '../../src/modules/identity/application/ports/usuario.repository';
import type { RepresentacionRepository } from '../../src/modules/identity/application/ports/representacion.repository';
import { OutboxWorker } from '../../src/modules/identity/infrastructure/messaging/outbox.worker';
import {
  DIAGNOSTICS_UNIT_OF_WORK,
  type DiagnosticsTransaction,
  type DiagnosticsUnitOfWork,
} from '../../src/modules/diagnostics/application/ports/diagnostics-unit-of-work.port';
import type { DiagnosticsRepository } from '../../src/modules/diagnostics/application/ports/diagnostics.repository';
import type { MinioStorageAdapter } from '../../src/modules/diagnostics/infrastructure/storage/minio-storage.adapter';
import { CargarResultadoLaboratorioUseCase } from '../../src/modules/diagnostics/application/use-cases/cargar-resultado-laboratorio.usecase';
import { CargarEstudioImagenesUseCase } from '../../src/modules/diagnostics/application/use-cases/cargar-estudio-imagenes.usecase';
import { RectificarResultadoDiagnosticoUseCase } from '../../src/modules/diagnostics/application/use-cases/rectificar-resultado.usecase';
import { AprobarResultadoUseCase } from '../../src/modules/diagnostics/application/use-cases/aprobar-resultado.usecase';
import { RechazarResultadoUseCase } from '../../src/modules/diagnostics/application/use-cases/rechazar-resultado.usecase';

const suite = integracionActiva ? describe : describe.skip;

const MAILHOG_API = process.env.MAILHOG_HTTP_URL ?? 'http://localhost:8025';
const BUCKET_DIAGNOSTICS = process.env.MINIO_BUCKET_DIAGNOSTICS ?? 'hospital-diagnostics';

interface MailHogMessage {
  ID: string;
  Content: {
    Headers: Record<string, string[] | undefined>;
    Body: string;
  };
}

interface Deferred<T = void> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function crearDeferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function decodificarQuotedPrintable(texto: string): string {
  const sinSaltosSuaves = texto.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < sinSaltosSuaves.length; i++) {
    if (
      sinSaltosSuaves[i] === '=' &&
      i + 2 < sinSaltosSuaves.length &&
      /^[0-9A-Fa-f]{2}$/.test(sinSaltosSuaves.slice(i + 1, i + 3))
    ) {
      bytes.push(parseInt(sinSaltosSuaves.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(sinSaltosSuaves.charCodeAt(i));
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

async function buscarCorreosMailHogPara(email: string): Promise<MailHogMessage[]> {
  const url = `${MAILHOG_API}/api/v2/search?kind=to&query=${encodeURIComponent(email)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`MailHog HTTP respondió ${res.status} al consultar ${url}`);
  }
  const body = (await res.json()) as { items?: MailHogMessage[] };
  return body.items ?? [];
}

function construirPdfSintetico(etiqueta: string, tamanioObjetivoBytes = 4096): Buffer {
  const cabecera = Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n% SINTETICO-SIN-PII: ${etiqueta}\n`,
    'utf8',
  );
  const pie = Buffer.from('\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'utf8');
  const rellenoLen = Math.max(0, tamanioObjetivoBytes - cabecera.length - pie.length);
  const relleno = Buffer.alloc(rellenoLen, 0x41);
  return Buffer.concat([cabecera, relleno, pie]);
}

function construirPngSintetico(etiqueta: string, tamanioObjetivoBytes = 2048): Buffer {
  const firmaPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const meta = Buffer.from(`IHDR-SINTETICO-${etiqueta}`, 'utf8');
  const rellenoLen = Math.max(0, tamanioObjetivoBytes - firmaPng.length - meta.length);
  return Buffer.concat([firmaPng, meta, Buffer.alloc(rellenoLen, 0x00)]);
}

function construirJpegSintetico(etiqueta: string, tamanioObjetivoBytes = 2048): Buffer {
  const firmaJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
  const meta = Buffer.from(`JFIF-SINTETICO-${etiqueta}`, 'utf8');
  const fin = Buffer.from([0xff, 0xd9]);
  const rellenoLen = Math.max(0, tamanioObjetivoBytes - firmaJpeg.length - meta.length - fin.length);
  return Buffer.concat([firmaJpeg, meta, Buffer.alloc(rellenoLen, 0x11), fin]);
}

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

suite(
  'Integración E2E: Flujo Clínico Completo de Diagnósticos 004 → 005 → 006 (Multipart + UoW + Concurrencia)',
  { timeout: 35_000 },
  () => {
    let app: NestFastifyApplication;
    let db: PgClient;
    let minioClient: MinioClient;
    let storageAdapter: MinioStorageAdapter;
    let diagnosticsRepo: DiagnosticsRepository;
    let diagnosticsUoW: DiagnosticsUnitOfWork;
    let configService: ConfigService<Env, true>;

    const usuariosCreados: string[] = [];
    const pacientesCreados: string[] = [];
    const doctoresCreados: string[] = [];
    const representacionesCreadas: string[] = [];
    const resultadosCreados = new Set<string>();
    const clavesMinioExtra = new Set<string>();

    beforeAll(async () => {
      app = await crearAppDePrueba();
      db = conexionAdmin();
      await db.connect();

      const resDb = await db.query<{ current_database: string }>('SELECT current_database()');
      expect(resDb.rows[0]?.current_database).toBe('hhrh_test');

      minioClient = app.get<MinioClient>(MINIO);
      storageAdapter = app.get<MinioStorageAdapter>('StoragePort');
      diagnosticsRepo = app.get<DiagnosticsRepository>('DiagnosticsRepository');
      diagnosticsUoW = app.get<DiagnosticsUnitOfWork>(DIAGNOSTICS_UNIT_OF_WORK);
      configService = app.get<ConfigService<Env, true>>(ConfigService);

      await storageAdapter.ensureBucket();
    });

    afterAll(async () => {
      vi.restoreAllMocks();

      for (const resultId of resultadosCreados) {
        const repRows = await db
          .query<{ report_file_key: string }>(
            'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
            [resultId],
          )
          .catch(() => ({ rows: [] as Array<{ report_file_key: string }> }));
        for (const r of repRows.rows) {
          if (r.report_file_key) clavesMinioExtra.add(r.report_file_key);
        }

        const assetRows = await db
          .query<{ file_key: string }>(
            'SELECT file_key FROM diagnostic_study_assets WHERE result_id = $1',
            [resultId],
          )
          .catch(() => ({ rows: [] as Array<{ file_key: string }> }));
        for (const a of assetRows.rows) {
          if (a.file_key) clavesMinioExtra.add(a.file_key);
        }
      }

      for (const key of clavesMinioExtra) {
        await minioClient.removeObject(BUCKET_DIAGNOSTICS, key).catch((e: unknown) => {
          console.warn(`[cleanup-warning] Objeto MinIO ${key}: ${(e as Error).message}`);
        });
      }

      for (const patId of pacientesCreados) {
        await db
          .query(`DELETE FROM outbox WHERE payload->>'patientId' = $1`, [patId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Outbox paciente ${patId}: ${(e as Error).message}`);
          });
      }

      for (const resultId of resultadosCreados) {
        await db
          .query('DELETE FROM diagnostic_study_assets WHERE result_id = $1', [resultId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Assets resultado ${resultId}: ${(e as Error).message}`);
          });
        await db
          .query('DELETE FROM diagnostic_results WHERE id = $1', [resultId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Resultado ${resultId}: ${(e as Error).message}`);
          });
      }

      for (const repId of representacionesCreadas) {
        await db
          .query('DELETE FROM representation_scopes WHERE representation_id = $1', [repId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Scope representación ${repId}: ${(e as Error).message}`);
          });
        await db
          .query('DELETE FROM representations WHERE id = $1', [repId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Representación ${repId}: ${(e as Error).message}`);
          });
      }

      for (const patId of pacientesCreados) {
        await db
          .query(
            'DELETE FROM diagnostic_study_assets WHERE result_id IN (SELECT id FROM diagnostic_results WHERE patient_id = $1)',
            [patId],
          )
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Assets paciente ${patId}: ${(e as Error).message}`);
          });
        await db
          .query('DELETE FROM diagnostic_results WHERE patient_id = $1', [patId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Resultados paciente ${patId}: ${(e as Error).message}`);
          });
        await db
          .query('DELETE FROM patients WHERE id = $1', [patId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Paciente ${patId}: ${(e as Error).message}`);
          });
      }

      for (const docId of doctoresCreados) {
        await db
          .query('DELETE FROM doctors WHERE id = $1', [docId])
          .catch((e: unknown) => {
            console.warn(`[cleanup-warning] Doctor ${docId}: ${(e as Error).message}`);
          });
      }

      for (const userId of usuariosCreados) {
        await eliminarUsuario(db, userId).catch((e: unknown) => {
          console.warn(`[cleanup-warning] Usuario ${userId}: ${(e as Error).message}`);
        });
      }

      await db.end();
      await app.close();
    });

    async function crearUsuario(rol: string, emailPersonalizado?: string): Promise<UsuarioDePrueba> {
      const u = await crearUsuarioDePrueba(db, {
        rol,
        ...(emailPersonalizado ? { email: emailPersonalizado } : {}),
      });
      usuariosCreados.push(u.id);
      return u;
    }

    async function crearPaciente(opciones: {
      userId?: string | null;
      firstName?: string;
      lastName?: string;
      birthDate?: string;
    } = {}): Promise<{ id: string; documentNumber: string }> {
      const id = randomUUID();
      const documentNumber = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
      await db.query(
        `INSERT INTO patients (
           id, user_id, document_type, document_number, first_name, last_name,
           birth_date, created_at, updated_at
         ) VALUES ($1, $2, 'DNI', $3, $4, $5, $6, now(), now())`,
        [
          id,
          opciones.userId ?? null,
          documentNumber,
          opciones.firstName ?? 'Paciente',
          opciones.lastName ?? 'Sintetico',
          opciones.birthDate ?? '1992-06-15',
        ],
      );
      pacientesCreados.push(id);
      return { id, documentNumber };
    }

    /**
     * Médico colegiado con la especialidad que informa el servicio indicado: Radiología para
     * IMAGENES y Patología Clínica para LABORATORIO (migración 0016).
     */
    async function crearMedicoColegiado(
      rol: 'VALIDADOR' | 'MEDICO' = 'VALIDADOR',
      servicio: 'LABORATORIO' | 'IMAGENES' = 'LABORATORIO',
    ): Promise<{
      doctorId: string;
      cmpNumber: string;
      usuario: UsuarioDePrueba;
    }> {
      const especialidad = await db.query<{ id: string }>(
        'SELECT id FROM specialties WHERE code = $1',
        [ESPECIALIDAD_INFORMANTE_POR_SERVICIO[servicio]],
      );
      const specialtyId = especialidad.rows[0]?.id;
      if (!specialtyId) {
        throw new Error(`Falta la especialidad ${ESPECIALIDAD_INFORMANTE_POR_SERVICIO[servicio]}.`);
      }

      const usuario = await crearUsuario(rol);
      const doctorId = randomUUID();
      const cmpNumber = `CMP-${Math.floor(10000 + Math.random() * 89999)}`;
      await db.query(
        `INSERT INTO doctors (id, user_id, specialty_id, cmp_number, active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, true, now(), now())`,
        [doctorId, usuario.id, specialtyId, cmpNumber],
      );
      doctoresCreados.push(doctorId);
      return { doctorId, cmpNumber, usuario };
    }

    async function crearRepresentacion(opciones: {
      patientId: string;
      representativeUserId: string;
      status: 'ACTIVA' | 'REVOCADA';
      scopes: Array<'CITAS' | 'RESULTADOS' | 'DATOS_PERSONALES'>;
      startsAt: Date;
      endsAt: Date;
    }): Promise<string> {
      const id = randomUUID();
      const revokedAt = opciones.status === 'REVOCADA' ? new Date() : null;
      await db.query(
        `INSERT INTO representations (
           id, patient_id, representative_user_id, status,
           starts_at, ends_at, granted_by, revoked_at, created_at, updated_at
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
      for (const scopeCode of opciones.scopes) {
        await db.query(
          'INSERT INTO representation_scopes (representation_id, scope_code) VALUES ($1, $2)',
          [id, scopeCode],
        );
      }
      representacionesCreadas.push(id);
      return id;
    }

    async function autenticarAgente(usuario: UsuarioDePrueba): Promise<{
      agent: ReturnType<typeof request.agent>;
      csrf: string;
    }> {
      const agent = request.agent(app.getHttpServer());
      const csrfLogin = await obtenerCsrf(agent);
      await agent
        .post(`${PREFIJO}/auth/login`)
        .set('x-csrf-token', csrfLogin)
        .send({
          documentType: 'DNI',
          documentNumber: usuario.documento,
          password: usuario.password,
        })
        .expect(200);
      const csrf = await obtenerCsrf(agent);
      return { agent, csrf };
    }

    function crearOutboxWorkerDePaciente(
      patientId: string,
      customTransporter?: Transporter,
    ): OutboxWorker {
      const realOutboxRepo = app.get<OutboxRepository>(OUTBOX_REPOSITORY);
      const repoAcotado: OutboxRepository = {
        enqueue: (eventType, payload) => realOutboxRepo.enqueue(eventType, payload),
        markSent: (id) => realOutboxRepo.markSent(id),
        markFailed: (id, err, attempts) => realOutboxRepo.markFailed(id, err, attempts),
        async claimBatch(limit) {
          const claimed = await db.query<{
            id: string;
            event_type: string;
            payload: Record<string, unknown>;
            attempts: number;
          }>(
            `UPDATE outbox
             SET status = 'PROCESSING', attempts = attempts + 1
             WHERE id IN (
               SELECT id FROM outbox
               WHERE status = 'PENDING'
                 AND next_attempt_at <= now()
                 AND payload->>'patientId' = $1
               ORDER BY created_at ASC
               LIMIT $2
               FOR UPDATE SKIP LOCKED
             )
             RETURNING id, event_type, payload, attempts`,
            [patientId, limit],
          );
          return claimed.rows.map((r) => ({
            id: r.id,
            eventType: r.event_type,
            payload: r.payload,
            attempts: Number(r.attempts),
          }));
        },
      };

      return new OutboxWorker(
        repoAcotado,
        configService,
        app.get<PacientePort>(PACIENTE_PORT),
        app.get<UsuarioRepository>(USUARIO_REPOSITORY),
        app.get<RepresentacionRepository>(REPRESENTACION_REPOSITORY),
        customTransporter,
      );
    }

    describe('1. Recorridos Completos E2E Multipart (004 Carga → 005 Validación → Outbox/MailHog → 006 Entrega)', () => {
      it('completa el recorrido íntegro de LABORATORIO por multipart/form-data desde carga >1MB hasta firma HMAC, MailHog y descarga binaria verificada', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const emailPaciente = `pac.lab.${randomUUID().slice(0, 8)}@hhrh.test`;
        const userPaciente = await crearUsuario('PACIENTE', emailPaciente);
        const paciente = await crearPaciente({
          userId: userPaciente.id,
          firstName: 'Lucia',
          lastName: 'PruebaLab',
        });
        const userRep = await crearUsuario('REPRESENTANTE');
        const ahora = Date.now();
        await crearRepresentacion({
          patientId: paciente.id,
          representativeUserId: userRep.id,
          status: 'ACTIVA',
          scopes: ['RESULTADOS'],
          startsAt: new Date(ahora - 3600_000),
          endsAt: new Date(ahora + 86_400_000),
        });
        const medico = await crearMedicoColegiado('VALIDADOR');

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);
        const { agent: pacAgent } = await autenticarAgente(userPaciente);
        const { agent: repAgent } = await autenticarAgente(userRep);
        const { agent: medAgent, csrf: medCsrf } = await autenticarAgente(medico.usuario);

        const valorSensibleInterno = 'GLUCOSA_INTERNA_CONFIDENCIAL_248_MG_DL';
        const pdfBytes = construirPdfSintetico(valorSensibleInterno, 1_250_000);
        const expectedSha256 = sha256Hex(pdfBytes);

        // A. Carga HTTP multipart/form-data real con streaming SHA-256
        const uploadRes = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'BIO-GLU-01')
          .field('examName', 'Glucosa Basal en Ayunas')
          .attach('file', pdfBytes, {
            filename: 'glucosa-sintetica.pdf',
            contentType: 'application/pdf',
          })
          .expect(201);

        const resultId = String(uploadRes.body.id);
        resultadosCreados.add(resultId);
        expect(uploadRes.body.status).toBe('PENDIENTE_VALIDACION');
        expect(uploadRes.body.version).toBe(1);
        expect(uploadRes.body.hashSha256).toBe(expectedSha256);

        // B. Verificar persistencia real en PostgreSQL, objeto físico en MinIO y evento de auditoría
        const dbPendiente = await db.query<{
          status: string;
          report_file_key: string;
          report_hash_sha256: string;
          report_size_bytes: number;
          hmac_signature: string | null;
        }>(
          `SELECT status, report_file_key, report_hash_sha256, report_size_bytes, hmac_signature
           FROM diagnostic_results WHERE id = $1`,
          [resultId],
        );
        expect(dbPendiente.rows[0]?.status).toBe('PENDIENTE_VALIDACION');
        expect(dbPendiente.rows[0]?.report_hash_sha256).toBe(expectedSha256);
        expect(dbPendiente.rows[0]?.report_size_bytes).toBe(pdfBytes.length);
        expect(dbPendiente.rows[0]?.hmac_signature).toBeNull();

        const statMinio = await minioClient.statObject(
          BUCKET_DIAGNOSTICS,
          dbPendiente.rows[0]!.report_file_key,
        );
        expect(statMinio.size).toBe(pdfBytes.length);

        const auditUpload = await db.query<{ event_type: string; actor_user_id: string }>(
          `SELECT event_type, actor_user_id FROM audit_events
           WHERE resource_id = $1 AND event_type = 'LAB_RESULT_UPLOADED'`,
          [resultId],
        );
        expect(auditUpload.rowCount).toBe(1);
        expect(auditUpload.rows[0]?.actor_user_id).toBe(techLab.id);

        // C. Paciente y representante bloqueados antes de la validación médica
        const listaPrevia = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/patient/${paciente.id}`)
          .expect(200);
        const itemPrevio = (listaPrevia.body as Array<Record<string, unknown>>).find(
          (x) => x.id === resultId,
        );
        expect(itemPrevio?.status).toBe('PENDIENTE_VALIDACION');
        expect(itemPrevio?.canDownload).toBe(false);
        expect(itemPrevio?.qrPayload).toBeNull();

        await pacAgent.get(`${PREFIJO}/diagnostics/results/${resultId}/download`).expect(403);
        await repAgent.get(`${PREFIJO}/diagnostics/results/${resultId}/download`).expect(403);

        // D. Médico validador lista bandeja pendiente, previsualiza el PDF y aprueba
        const bandejaRes = await medAgent
          .get(`${PREFIJO}/diagnostics/validation/pending?serviceType=LABORATORIO`)
          .expect(200);
        const itemBandeja = (bandejaRes.body as Array<Record<string, unknown>>).find(
          (x) => x.id === resultId,
        );
        expect(itemBandeja).toBeDefined();
        expect(itemBandeja?.patientDocument).toBe(paciente.documentNumber);
        expect(itemBandeja?.version).toBe(1);

        const previewRes = await medAgent
          .get(`${PREFIJO}/diagnostics/validation/${resultId}/preview`)
          .expect(200);
        expect(previewRes.body.version).toBe(1);
        expect(previewRes.body.expiresInSeconds).toBe(300);
        expect(previewRes.body.reportHashSha256).toBe(expectedSha256);
        const previewFetch = await fetch(String(previewRes.body.reportPreviewUrl));
        expect(previewFetch.status).toBe(200);
        expect(Buffer.from(await previewFetch.arrayBuffer()).equals(pdfBytes)).toBe(true);

        const approveRes = await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'APPROVE', expectedVersion: 1 })
          .expect(200);

        expect(approveRes.body.status).toBe('VALIDADO');
        expect(approveRes.body.version).toBe(2);
        expect(approveRes.body.canDownload).toBe(true);
        expect(approveRes.body.doctorCmp).toBe(medico.cmpNumber);
        expect(approveRes.body.qrPayload).toBe(
          `HHRH|DOC|${resultId}|${medico.cmpNumber.toUpperCase()}|${expectedSha256}`,
        );

        // E. Verificar firma HMAC-SHA256, auditoría y evento en Outbox
        const entidadValidada = await diagnosticsRepo.findById(resultId);
        expect(entidadValidada?.estado).toBe('VALIDADO');
        expect(entidadValidada?.firmaHmac).toHaveLength(64);
        const hmacSecret = configService.get('CLINICAL_HMAC_SECRET', { infer: true });
        expect(entidadValidada?.verificarIntegridad(hmacSecret, medico.cmpNumber)).toBe(true);

        const auditApprove = await db.query<{ event_type: string }>(
          `SELECT event_type FROM audit_events
           WHERE resource_id = $1 AND event_type = 'CLINICAL_REPORT_APPROVED'`,
          [resultId],
        );
        expect(auditApprove.rowCount).toBe(1);

        const outboxBefore = await db.query<{ id: string; status: string }>(
          `SELECT id, status FROM outbox
           WHERE event_type = 'DIAGNOSTIC_RESULT_PUBLISHED' AND payload->>'resultId' = $1`,
          [resultId],
        );
        expect(outboxBefore.rowCount).toBe(1);
        expect(outboxBefore.rows[0]?.status).toBe('PENDING');

        // F. Ejecutar OutboxWorker contra MailHog real
        await crearOutboxWorkerDePaciente(paciente.id).procesar();

        const outboxAfter = await db.query<{ status: string }>(
          `SELECT status FROM outbox WHERE id = $1`,
          [outboxBefore.rows[0]!.id],
        );
        expect(outboxAfter.rows[0]?.status).toBe('SENT');

        const mensajesMailHog = await buscarCorreosMailHogPara(emailPaciente);
        expect(mensajesMailHog.length).toBeGreaterThanOrEqual(1);
        const cuerpoCorreo = decodificarQuotedPrintable(mensajesMailHog[0]!.Content.Body);
        expect(cuerpoCorreo).toContain('Glucosa Basal en Ayunas');
        expect(cuerpoCorreo).toContain(medico.cmpNumber);
        expect(cuerpoCorreo).not.toContain(valorSensibleInterno);
        expect(cuerpoCorreo).not.toContain('248');

        // G & H. Paciente y representante descargan vía URL prefirmada (TTL=900s) con integridad exacta
        const listaValidada = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/patient/${paciente.id}`)
          .expect(200);
        const itemValidado = (listaValidada.body as Array<Record<string, unknown>>).find(
          (x) => x.id === resultId,
        );
        expect(itemValidado?.status).toBe('VALIDADO');
        expect(itemValidado?.version).toBe(2);
        expect(itemValidado?.canDownload).toBe(true);
        expect(itemValidado?.doctorCmp).toBe(medico.cmpNumber);
        expect(itemValidado?.doctorName).toBeTruthy();

        for (const actorAgent of [pacAgent, repAgent]) {
          const dlRes = await actorAgent
            .get(`${PREFIJO}/diagnostics/results/${resultId}/download`)
            .expect(200);
          expect(dlRes.body.resultId).toBe(resultId);
          expect(dlRes.body.expiresInSeconds).toBe(900);
          expect(String(dlRes.body.downloadUrl)).toContain('X-Amz-Expires=900');

          const minioRes = await fetch(String(dlRes.body.downloadUrl));
          expect(minioRes.status).toBe(200);
          const descargado = Buffer.from(await minioRes.arrayBuffer());
          expect(descargado.equals(pdfBytes)).toBe(true);
          expect(sha256Hex(descargado)).toBe(expectedSha256);
        }

        const auditDownloads = await db.query<{ action: string }>(
          `SELECT action FROM audit_events
           WHERE resource_id = $1 AND event_type = 'CLINICAL_DATA_DOWNLOAD'`,
          [resultId],
        );
        expect(auditDownloads.rowCount).toBe(2);
      });

      it('completa el recorrido íntegro de IMAGENES por multipart/form-data (informe PDF + PNG + JPEG) para paciente menor sin usuario', async () => {
        const techImg = await crearUsuario('IMAGENES');
        const pacienteMenor = await crearPaciente({
          userId: null,
          firstName: 'Mateo',
          lastName: 'MenorRx',
          birthDate: '2018-04-10',
        });

        const emailRepResultados = `rep.res.${randomUUID().slice(0, 8)}@hhrh.test`;
        const emailRepSoloCitas = `rep.citas.${randomUUID().slice(0, 8)}@hhrh.test`;
        const userRepResultados = await crearUsuario('REPRESENTANTE', emailRepResultados);
        const userRepSoloCitas = await crearUsuario('REPRESENTANTE', emailRepSoloCitas);

        const ahora = Date.now();
        await crearRepresentacion({
          patientId: pacienteMenor.id,
          representativeUserId: userRepResultados.id,
          status: 'ACTIVA',
          scopes: ['RESULTADOS'],
          startsAt: new Date(ahora - 3600_000),
          endsAt: new Date(ahora + 86_400_000),
        });
        await crearRepresentacion({
          patientId: pacienteMenor.id,
          representativeUserId: userRepSoloCitas.id,
          status: 'ACTIVA',
          scopes: ['CITAS'],
          startsAt: new Date(ahora - 3600_000),
          endsAt: new Date(ahora + 86_400_000),
        });

        const radiologo = await crearMedicoColegiado('MEDICO', 'IMAGENES');

        const { agent: imgAgent, csrf: imgCsrf } = await autenticarAgente(techImg);
        const { agent: repAgent } = await autenticarAgente(userRepResultados);
        const { agent: radAgent, csrf: radCsrf } = await autenticarAgente(radiologo.usuario);

        const reportPdf = construirPdfSintetico('HALLAZGO_RADIOLOGICO_CONFIDENCIAL_INFILTRADO', 8192);
        const placaPng = construirPngSintetico('PLACA-PA-TORAX', 4096);
        const placaJpeg = construirJpegSintetico('PLACA-LATERAL-TORAX', 4096);

        const uploadRes = await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', pacienteMenor.documentNumber)
          .field('modality', 'RAYOS_X')
          .field('studyCode', 'RX-TOR-02')
          .field('studyName', 'Radiografía de Tórax PA y Lateral')
          .attach('report', reportPdf, {
            filename: 'informe-torax.pdf',
            contentType: 'application/pdf',
          })
          .attach('images', placaPng, {
            filename: 'torax-pa.png',
            contentType: 'image/png',
          })
          .attach('images', placaJpeg, {
            filename: 'torax-lat.jpg',
            contentType: 'image/jpeg',
          })
          .expect(201);

        const studyId = String(uploadRes.body.id);
        resultadosCreados.add(studyId);
        expect(uploadRes.body.status).toBe('PENDIENTE_VALIDACION');
        expect(uploadRes.body.version).toBe(1);
        expect(uploadRes.body.assetsCount).toBe(2);
        expect(uploadRes.body.hashSha256).toBe(sha256Hex(reportPdf));

        const assetsDb = await db.query<{
          id: string;
          file_key: string;
          hash_sha256: string;
          asset_order: number;
        }>(
          `SELECT id, file_key, hash_sha256, asset_order
           FROM diagnostic_study_assets WHERE result_id = $1 ORDER BY asset_order`,
          [studyId],
        );
        expect(assetsDb.rowCount).toBe(2);
        expect(assetsDb.rows[0]?.hash_sha256).toBe(sha256Hex(placaPng));
        expect(assetsDb.rows[1]?.hash_sha256).toBe(sha256Hex(placaJpeg));

        await repAgent.get(`${PREFIJO}/diagnostics/results/${studyId}/download`).expect(403);
        await repAgent
          .get(`${PREFIJO}/diagnostics/results/${studyId}/assets/${assetsDb.rows[0]!.id}/download`)
          .expect(403);

        const previewRes = await radAgent
          .get(`${PREFIJO}/diagnostics/validation/${studyId}/preview`)
          .expect(200);
        expect(previewRes.body.assets).toHaveLength(2);
        expect(previewRes.body.version).toBe(1);

        await radAgent
          .post(`${PREFIJO}/diagnostics/validation/${studyId}/validate`)
          .set('x-csrf-token', radCsrf)
          .send({ action: 'APPROVE', expectedVersion: 1 })
          .expect(200);

        await crearOutboxWorkerDePaciente(pacienteMenor.id).procesar();

        const correosRepAutorizado = await buscarCorreosMailHogPara(emailRepResultados);
        expect(correosRepAutorizado.length).toBeGreaterThanOrEqual(1);
        const bodyMail = decodificarQuotedPrintable(correosRepAutorizado[0]!.Content.Body);
        expect(bodyMail).toContain('Radiografía de Tórax PA y Lateral');
        expect(bodyMail).not.toContain('INFILTRADO');

        const correosRepNoAutorizado = await buscarCorreosMailHogPara(emailRepSoloCitas);
        expect(correosRepNoAutorizado).toHaveLength(0);

        const listaRep = await repAgent
          .get(`${PREFIJO}/diagnostics/results/patient/${pacienteMenor.id}`)
          .expect(200);
        const estudioPublicado = (
          listaRep.body as Array<{ id: string; canDownload: boolean; assets: Array<{ id: string }> }>
        ).find((x) => x.id === studyId);
        expect(estudioPublicado?.canDownload).toBe(true);
        expect(estudioPublicado?.assets).toHaveLength(2);

        const dlPdf = await repAgent
          .get(`${PREFIJO}/diagnostics/results/${studyId}/download`)
          .expect(200);
        const pdfDescargado = Buffer.from(
          await (await fetch(String(dlPdf.body.downloadUrl))).arrayBuffer(),
        );
        expect(pdfDescargado.equals(reportPdf)).toBe(true);

        const dlAsset1 = await repAgent
          .get(`${PREFIJO}/diagnostics/results/${studyId}/assets/${assetsDb.rows[0]!.id}/download`)
          .expect(200);
        expect(dlAsset1.body.expiresInSeconds).toBe(900);
        const asset1Descargado = Buffer.from(
          await (await fetch(String(dlAsset1.body.downloadUrl))).arrayBuffer(),
        );
        expect(asset1Descargado.equals(placaPng)).toBe(true);

        const dlAsset2 = await repAgent
          .get(`${PREFIJO}/diagnostics/results/${studyId}/assets/${assetsDb.rows[1]!.id}/download`)
          .expect(200);
        const asset2Descargado = Buffer.from(
          await (await fetch(String(dlAsset2.body.downloadUrl))).arrayBuffer(),
        );
        expect(asset2Descargado.equals(placaJpeg)).toBe(true);

        const auditAssetDl = await db.query<{ asset_id: string }>(
          `SELECT metadata->>'assetId' AS asset_id FROM audit_events
           WHERE event_type = 'CLINICAL_DATA_DOWNLOAD'
             AND action = 'DOWNLOAD_DIAGNOSTIC_ASSET'
             AND resource_id = $1`,
          [studyId],
        );
        expect(auditAssetDl.rowCount).toBe(2);
        expect(auditAssetDl.rows.map((r) => r.asset_id).sort()).toEqual(
          [assetsDb.rows[0]!.id, assetsDb.rows[1]!.id].sort(),
        );
      });
    });

    describe('2. Rechazo Médico, Ocultamiento al Paciente, Rectificación con expectedVersion e Inmutabilidad', () => {
      it('ejecuta rechazo facultativo (>=10 chars), oculta motivo al paciente, rectifica con expectedVersion y bloquea con 409 toda modificación tras validar', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const userPaciente = await crearUsuario('PACIENTE');
        const paciente = await crearPaciente({ userId: userPaciente.id });
        const medico = await crearMedicoColegiado('VALIDADOR');

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);
        const { agent: pacAgent } = await autenticarAgente(userPaciente);
        const { agent: medAgent, csrf: medCsrf } = await autenticarAgente(medico.usuario);

        const pdfBorrador = construirPdfSintetico('BORRADOR-V1-CON-ERROR');
        const createRes = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'HEMATOLOGIA')
          .field('examCode', 'HEM-009')
          .field('examName', 'Hemograma Automatizado')
          .attach('file', pdfBorrador, {
            filename: 'hemograma-v1.pdf',
            contentType: 'application/pdf',
          })
          .expect(201);

        const resultId = String(createRes.body.id);
        resultadosCreados.add(resultId);
        expect(createRes.body.version).toBe(1);

        const filaInicial = await db.query<{ report_file_key: string }>(
          'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        const claveBorradorV1 = filaInicial.rows[0]!.report_file_key;

        await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'REJECT' })
          .expect(422);

        await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'REJECT', rejectionReason: 'corto' })
          .expect(422);

        const motivoInterno = 'Discrepancia en serie plaquetaria; verificar frotis periférico';
        const rejectRes = await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'REJECT', expectedVersion: 1, rejectionReason: motivoInterno })
          .expect(200);

        expect(rejectRes.body.status).toBe('RECHAZADO');
        expect(rejectRes.body.version).toBe(2);
        expect(rejectRes.body.rejectionReason).toBe(motivoInterno);

        await pacAgent.get(`${PREFIJO}/diagnostics/results/${resultId}/download`).expect(403);

        const listaPacienteRechazado = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/patient/${paciente.id}`)
          .expect(200);
        const vistaPaciente = (listaPacienteRechazado.body as Array<Record<string, unknown>>).find(
          (x) => x.id === resultId,
        );
        expect(vistaPaciente?.canDownload).toBe(false);
        expect(vistaPaciente?.rejectionReason).toBeNull();
        expect(vistaPaciente?.status).toBe('PENDIENTE_VALIDACION');
        expect(JSON.stringify(vistaPaciente)).not.toContain('plaquetaria');

        const pdfCorregido = construirPdfSintetico('INFORME-V2-RECTIFICADO-VALIDO', 6144);
        const hashCorregido = sha256Hex(pdfCorregido);

        // Rectificación con expectedVersion obsoleta (1 en vez de 2) -> 409 Conflict
        await labAgent
          .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
          .set('x-csrf-token', labCsrf)
          .field('expectedVersion', '1')
          .attach('file', pdfCorregido, {
            filename: 'hemograma-stale.pdf',
            contentType: 'application/pdf',
          })
          .expect(409);

        // Rectificación con expectedVersion vigente (2) -> 200 (versión pasa a 3)
        const rectifyRes = await labAgent
          .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
          .set('x-csrf-token', labCsrf)
          .field('expectedVersion', '2')
          .attach('file', pdfCorregido, {
            filename: 'hemograma-v2.pdf',
            contentType: 'application/pdf',
          })
          .expect(200);

        expect(rectifyRes.body.status).toBe('PENDIENTE_VALIDACION');
        expect(rectifyRes.body.version).toBe(3);
        expect(rectifyRes.body.hashSha256).toBe(hashCorregido);

        await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, claveBorradorV1)).rejects.toThrow();

        // Aprobación de la versión 3 -> versión 4 VALIDADO
        const appRes = await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'APPROVE', expectedVersion: 3 })
          .expect(200);
        expect(appRes.body.version).toBe(4);

        // Intentos posteriores de modificar archivo, re-aprobar o rechazar -> 409 Conflict
        const pdfIntruso = construirPdfSintetico('INTENTO-SOBRESCRITURA-ILEGAL');
        await labAgent
          .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
          .set('x-csrf-token', labCsrf)
          .field('expectedVersion', '4')
          .attach('file', pdfIntruso, {
            filename: 'alterado.pdf',
            contentType: 'application/pdf',
          })
          .expect(409);

        await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'APPROVE' })
          .expect(409);

        await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({
            action: 'REJECT',
            rejectionReason: 'Intento de anular informe ya firmado y entregado',
          })
          .expect(409);

        const dlFinal = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/${resultId}/download`)
          .expect(200);
        const bytesFinales = Buffer.from(
          await (await fetch(String(dlFinal.body.downloadUrl))).arrayBuffer(),
        );
        expect(bytesFinales.equals(pdfCorregido)).toBe(true);
        expect(sha256Hex(bytesFinales)).toBe(hashCorregido);
      });
    });

    describe('3. Permisos RBAC, Servicio Cruzado, Colegiatura, Representaciones y Validación Multipart', () => {
      it('rechaza roles sin permiso en carga, validación y descarga (incluyendo AUDITOR, ADMINISTRADOR, AGENTE_ADMISION, servicio cruzado y médico sin CMP)', async () => {
        const userPaciente = await crearUsuario('PACIENTE');
        const paciente = await crearPaciente({ userId: userPaciente.id });
        const userAjeno = await crearUsuario('PACIENTE');
        await crearPaciente({ userId: userAjeno.id });

        const userLab = await crearUsuario('LABORATORIO');
        const userImg = await crearUsuario('IMAGENES');
        const userAdmin = await crearUsuario('ADMINISTRADOR');
        const userAdmision = await crearUsuario('AGENTE_ADMISION');
        const userAuditor = await crearUsuario('AUDITOR');
        const userMedicoSinCmp = await crearUsuario('MEDICO');
        const medicoValido = await crearMedicoColegiado('VALIDADOR', 'IMAGENES');
        const patologoClinico = await crearMedicoColegiado('VALIDADOR', 'LABORATORIO');

        const repSoloCitas = await crearUsuario('REPRESENTANTE');
        const repVencido = await crearUsuario('REPRESENTANTE');
        const repRevocado = await crearUsuario('REPRESENTANTE');

        const ahora = Date.now();
        await crearRepresentacion({
          patientId: paciente.id,
          representativeUserId: repSoloCitas.id,
          status: 'ACTIVA',
          scopes: ['CITAS'],
          startsAt: new Date(ahora - 3600_000),
          endsAt: new Date(ahora + 3600_000),
        });
        await crearRepresentacion({
          patientId: paciente.id,
          representativeUserId: repVencido.id,
          status: 'ACTIVA',
          scopes: ['RESULTADOS'],
          startsAt: new Date(ahora - 7200_000),
          endsAt: new Date(ahora - 3600_000),
        });
        await crearRepresentacion({
          patientId: paciente.id,
          representativeUserId: repRevocado.id,
          status: 'REVOCADA',
          scopes: ['RESULTADOS'],
          startsAt: new Date(ahora - 3600_000),
          endsAt: new Date(ahora + 3600_000),
        });

        const pdfValido = construirPdfSintetico('CONTROL-PERMISOS');
        const pngValido = construirPngSintetico('PLACA-CONTROL');

        const { agent: imgAgent, csrf: imgCsrf } = await autenticarAgente(userImg);
        const { agent: medValidoAgent, csrf: medValidoCsrf } = await autenticarAgente(
          medicoValido.usuario,
        );

        const creadoImg = await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'ECOGRAFIA')
          .field('studyCode', 'ECO-ABD-01')
          .field('studyName', 'Ecografía Abdominal')
          .attach('report', pdfValido, { filename: 'eco.pdf', contentType: 'application/pdf' })
          .attach('images', pngValido, { filename: 'eco1.png', contentType: 'image/png' })
          .expect(201);
        const studyId = String(creadoImg.body.id);
        resultadosCreados.add(studyId);

        const { agent: medSinCmpAgent, csrf: medSinCmpCsrf } =
          await autenticarAgente(userMedicoSinCmp);
        await medSinCmpAgent
          .post(`${PREFIJO}/diagnostics/validation/${studyId}/validate`)
          .set('x-csrf-token', medSinCmpCsrf)
          .send({ action: 'APPROVE' })
          .expect(422);
        await medSinCmpAgent
          .post(`${PREFIJO}/diagnostics/validation/${studyId}/validate`)
          .set('x-csrf-token', medSinCmpCsrf)
          .send({ action: 'REJECT', rejectionReason: 'Observación sin colegiatura registrada' })
          .expect(422);

        // Servicio cruzado: un patólogo clínico no informa estudios de imágenes.
        const { agent: patologoAgent, csrf: patologoCsrf } = await autenticarAgente(
          patologoClinico.usuario,
        );
        await patologoAgent
          .post(`${PREFIJO}/diagnostics/validation/${studyId}/validate`)
          .set('x-csrf-token', patologoCsrf)
          .send({ action: 'APPROVE' })
          .expect(403);
        await patologoAgent.get(`${PREFIJO}/diagnostics/validation/${studyId}/preview`).expect(403);

        await medValidoAgent
          .post(`${PREFIJO}/diagnostics/validation/${studyId}/validate`)
          .set('x-csrf-token', medValidoCsrf)
          .send({ action: 'APPROVE' })
          .expect(200);

        const assetRows = await db.query<{ id: string }>(
          'SELECT id FROM diagnostic_study_assets WHERE result_id = $1',
          [studyId],
        );
        const assetId = assetRows.rows[0]!.id;

        for (const actor of [userPaciente, userImg, userAdmin, userAdmision, userAuditor]) {
          const { agent, csrf } = await autenticarAgente(actor);
          await agent
            .post(`${PREFIJO}/diagnostics/laboratory/results`)
            .set('x-csrf-token', csrf)
            .field('patientDocument', paciente.documentNumber)
            .field('area', 'BIOQUIMICA')
            .field('examCode', 'GLU-01')
            .field('examName', 'Glucosa')
            .attach('file', pdfValido, { filename: 'g.pdf', contentType: 'application/pdf' })
            .expect(403);
        }

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(userLab);
        await labAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'RAYOS_X')
          .field('studyCode', 'RX-01')
          .field('studyName', 'Rx Tórax')
          .attach('report', pdfValido, { filename: 'rx.pdf', contentType: 'application/pdf' })
          .expect(403);
        await labAgent.get(`${PREFIJO}/diagnostics/validation/pending`).expect(403);
        await labAgent
          .post(`${PREFIJO}/diagnostics/validation/${studyId}/validate`)
          .set('x-csrf-token', labCsrf)
          .send({ action: 'APPROVE' })
          .expect(403);
        await labAgent.get(`${PREFIJO}/diagnostics/results/${studyId}/download`).expect(403);
        await labAgent
          .get(`${PREFIJO}/diagnostics/results/${studyId}/assets/${assetId}/download`)
          .expect(403);

        for (const noAutorizado of [
          userAjeno,
          userAdmin,
          userAdmision,
          userAuditor,
          repSoloCitas,
          repVencido,
          repRevocado,
        ]) {
          const { agent } = await autenticarAgente(noAutorizado);
          await agent.get(`${PREFIJO}/diagnostics/results/patient/${paciente.id}`).expect(403);
          await agent.get(`${PREFIJO}/diagnostics/results/${studyId}/download`).expect(403);
          await agent
            .get(`${PREFIJO}/diagnostics/results/${studyId}/assets/${assetId}/download`)
            .expect(403);
        }
      });

      it('rechaza payloads no-multipart (415), archivos corruptos, MIME incoherente, exceso de tamaño (>10MB PDF / >5MB imagen) y más de 3 imágenes', async () => {
        const userLab = await crearUsuario('LABORATORIO');
        const userImg = await crearUsuario('IMAGENES');
        const paciente = await crearPaciente();

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(userLab);
        const { agent: imgAgent, csrf: imgCsrf } = await autenticarAgente(userImg);

        // 0. Rechazo de JSON/Base64 en endpoint multipart -> 415 Unsupported Media Type
        await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .send({
            patientDocument: paciente.documentNumber,
            area: 'BIOQUIMICA',
            examCode: 'BIO-01',
            examName: 'Perfil Hepático',
          })
          .expect(415);

        // 1. Cabecera binaria no PDF -> 415
        await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'BIO-01')
          .field('examName', 'Perfil Hepático')
          .attach('file', Buffer.from('ESTE_NO_ES_UN_ARCHIVO_PDF'), {
            filename: 'falso.pdf',
            contentType: 'application/pdf',
          })
          .expect(415);

        // 2. MIME declarado inválido -> 415
        await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'BIO-01')
          .field('examName', 'Perfil Hepático')
          .attach('file', construirPdfSintetico('MIME-INVALIDO'), {
            filename: 'doc.doc',
            contentType: 'application/msword',
          })
          .expect(415);

        // 3. PDF mayor a 10 MB -> 413 Payload Too Large en streaming multipart
        const pdfExcesivo = Buffer.alloc(10 * 1024 * 1024 + 512, 0x42);
        pdfExcesivo.write('%PDF-1.4\n');
        await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'BIO-01')
          .field('examName', 'Perfil Hepático')
          .attach('file', pdfExcesivo, {
            filename: 'excesivo.pdf',
            contentType: 'application/pdf',
          })
          .expect(413);

        // 4. Documento de paciente inexistente -> 404
        await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', '99999999')
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'BIO-01')
          .field('examName', 'Perfil Hepático')
          .attach('file', construirPdfSintetico('PACIENTE-NO-EXISTE'), {
            filename: 'ok.pdf',
            contentType: 'application/pdf',
          })
          .expect(404);

        const reportValidoBuf = construirPdfSintetico('RX-VALIDO');
        const pngValidoBuf = construirPngSintetico('PNG-VALIDO');

        // 5. Discrepancia entre bytes reales (PNG) y MIME declarado (image/jpeg) -> 415
        await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'RAYOS_X')
          .field('studyCode', 'RX-01')
          .field('studyName', 'Radiografía Cervical')
          .attach('report', reportValidoBuf, {
            filename: 'rx.pdf',
            contentType: 'application/pdf',
          })
          .attach('images', pngValidoBuf, {
            filename: 'falso.jpg',
            contentType: 'image/jpeg',
          })
          .expect(415);

        // 6. Imagen clave mayor a 5 MB -> 413 Payload Too Large
        const pngExcesivo = construirPngSintetico('PNG-PESADO', 5 * 1024 * 1024 + 512);
        await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'RAYOS_X')
          .field('studyCode', 'RX-01')
          .field('studyName', 'Radiografía Cervical')
          .attach('report', reportValidoBuf, {
            filename: 'rx.pdf',
            contentType: 'application/pdf',
          })
          .attach('images', pngExcesivo, {
            filename: 'pesada.png',
            contentType: 'image/png',
          })
          .expect(413);

        // 7. Más de 3 imágenes adjuntas -> 422 Unprocessable Entity
        await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'TOMOGRAFIA')
          .field('studyCode', 'TAC-01')
          .field('studyName', 'Tomografía Cerebral')
          .attach('report', reportValidoBuf, {
            filename: 'tac.pdf',
            contentType: 'application/pdf',
          })
          .attach('images', pngValidoBuf, { filename: '1.png', contentType: 'image/png' })
          .attach('images', pngValidoBuf, { filename: '2.png', contentType: 'image/png' })
          .attach('images', pngValidoBuf, { filename: '3.png', contentType: 'image/png' })
          .attach('images', pngValidoBuf, { filename: '4.png', contentType: 'image/png' })
          .expect(422);
      });
    });

    describe('4. Fallos Inyectados y Consistencia entre MinIO, PostgreSQL, Auditoría, Outbox y SMTP', () => {
      it('limpia en MinIO los objetos parciales y no deja filas en PostgreSQL ni auditoría cuando falla el almacenamiento en la 2da imagen', async () => {
        const userImg = await crearUsuario('IMAGENES');
        const paciente = await crearPaciente();
        const { agent: imgAgent, csrf: imgCsrf } = await autenticarAgente(userImg);

        const clavesSubidasAntesDeFallar: string[] = [];
        const uploadOriginal = storageAdapter.uploadFile.bind(storageAdapter);
        let llamada = 0;

        const spyUpload = vi
          .spyOn(storageAdapter, 'uploadFile')
          .mockImplementation(async (key: string, buffer: Buffer, mimeType: string) => {
            llamada += 1;
            if (llamada <= 2) {
              await uploadOriginal(key, buffer, mimeType);
              clavesSubidasAntesDeFallar.push(key);
              return;
            }
            const { AppException: AppEx, ERRORES: ERR } = await import(
              '../../src/shared/http/app.exception'
            );
            throw new AppEx(
              ERR.STORAGE_UNAVAILABLE,
              502,
              'Fallo simulado de almacenamiento S3 en segunda imagen.',
            );
          });

        try {
          await imgAgent
            .post(`${PREFIJO}/diagnostics/imaging/studies`)
            .set('x-csrf-token', imgCsrf)
            .field('patientDocument', paciente.documentNumber)
            .field('modality', 'RAYOS_X')
            .field('studyCode', 'RX-FAIL-S3')
            .field('studyName', 'Estudio con fallo S3 parcial')
            .attach('report', construirPdfSintetico('REPORTE-PARCIAL'), {
              filename: 'rep.pdf',
              contentType: 'application/pdf',
            })
            .attach('images', construirPngSintetico('IMG-1'), {
              filename: '1.png',
              contentType: 'image/png',
            })
            .attach('images', construirJpegSintetico('IMG-2'), {
              filename: '2.jpg',
              contentType: 'image/jpeg',
            })
            .expect(502);
        } finally {
          spyUpload.mockRestore();
        }

        expect(clavesSubidasAntesDeFallar).toHaveLength(2);
        for (const key of clavesSubidasAntesDeFallar) {
          await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, key)).rejects.toThrow();
        }

        const filasDb = await db.query(
          'SELECT id FROM diagnostic_results WHERE patient_id = $1',
          [paciente.id],
        );
        expect(filasDb.rowCount).toBe(0);
      });

      it('revierte la transacción PostgreSQL y elimina los objetos ya subidos en MinIO cuando falla la auditoría post-insert', async () => {
        const userImg = await crearUsuario('IMAGENES');
        const paciente = await crearPaciente();

        const clavesSubidasAMinio: string[] = [];
        const uploadOriginal = storageAdapter.uploadFile.bind(storageAdapter);
        const spyUpload = vi
          .spyOn(storageAdapter, 'uploadFile')
          .mockImplementation(async (key: string, buffer: Buffer, mimeType: string) => {
            await uploadOriginal(key, buffer, mimeType);
            clavesSubidasAMinio.push(key);
          });

        const uowFallaAuditoria: DiagnosticsUnitOfWork = {
          execute<T>(
            resultId: string,
            operation: (tx: DiagnosticsTransaction) => Promise<T>,
          ): Promise<T> {
            return diagnosticsUoW.execute(resultId, (tx) =>
              operation({
                ...tx,
                auditoria: {
                  append: () =>
                    Promise.reject(
                      new Error('Fallo crítico de auditoría post-insert en PostgreSQL'),
                    ),
                },
              }),
            );
          },
        };

        const useCaseConFallo = new CargarEstudioImagenesUseCase(
          uowFallaAuditoria,
          storageAdapter,
          app.get<PacientePort>(PACIENTE_PORT),
        );

        try {
          await expect(
            useCaseConFallo.ejecutar(
              {
                patientDocument: paciente.documentNumber,
                modality: 'ECOGRAFIA',
                studyCode: 'ECO-ROLLBACK',
                studyName: 'Ecografía con fallo de auditoría',
              },
              construirPdfSintetico('REPORTE-HUERFANO-EVITADO'),
              'eco.pdf',
              [
                {
                  buffer: construirPngSintetico('ASSET-HUERFANO-EVITADO'),
                  fileName: 'eco1.png',
                  mimeType: 'image/png',
                },
              ],
              userImg.id,
              '127.0.0.1',
            ),
          ).rejects.toThrow('Fallo crítico de auditoría post-insert en PostgreSQL');
        } finally {
          spyUpload.mockRestore();
        }

        expect(clavesSubidasAMinio).toHaveLength(2);
        for (const key of clavesSubidasAMinio) {
          await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, key)).rejects.toThrow();
        }

        const filasRes = await db.query(
          'SELECT id FROM diagnostic_results WHERE patient_id = $1',
          [paciente.id],
        );
        expect(filasRes.rowCount).toBe(0);
      });

      it('revierte íntegramente el cambio de estado en PostgreSQL si falla Outbox o Auditoría durante la validación o el rechazo médico', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const paciente = await crearPaciente();
        const medico = await crearMedicoColegiado('VALIDADOR');

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);
        const creado = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'INMUNOLOGIA')
          .field('examCode', 'INM-01')
          .field('examName', 'Proteína C Reactiva')
          .attach('file', construirPdfSintetico('PRUEBA-ATOMICIDAD-VALIDACION'), {
            filename: 'pcr.pdf',
            contentType: 'application/pdf',
          })
          .expect(201);
        const resultId = String(creado.body.id);
        resultadosCreados.add(resultId);

        const dispRepo = app.get('DisponibilidadRepository');

        const uowFallaOutbox: DiagnosticsUnitOfWork = {
          execute<T>(id: string, op: (tx: DiagnosticsTransaction) => Promise<T>): Promise<T> {
            return diagnosticsUoW.execute(id, (tx) =>
              op({
                ...tx,
                outbox: {
                  enqueue: () =>
                    Promise.reject(new Error('Fallo inyectado al insertar en tabla outbox')),
                },
              }),
            );
          },
        };

        const aprobarFallaOutbox = new AprobarResultadoUseCase(
          uowFallaOutbox,
          dispRepo,
          configService,
        );

        await expect(
          aprobarFallaOutbox.ejecutar(resultId, medico.usuario.id, ['VALIDADOR'], '127.0.0.1'),
        ).rejects.toThrow('Fallo inyectado al insertar en tabla outbox');

        const uowFallaAudit: DiagnosticsUnitOfWork = {
          execute<T>(id: string, op: (tx: DiagnosticsTransaction) => Promise<T>): Promise<T> {
            return diagnosticsUoW.execute(id, (tx) =>
              op({
                ...tx,
                auditoria: {
                  append: () =>
                    Promise.reject(new Error('Fallo inyectado al insertar en audit_events')),
                },
              }),
            );
          },
        };

        const aprobarFallaAudit = new AprobarResultadoUseCase(
          uowFallaAudit,
          dispRepo,
          configService,
        );

        await expect(
          aprobarFallaAudit.ejecutar(resultId, medico.usuario.id, ['VALIDADOR'], '127.0.0.1'),
        ).rejects.toThrow('Fallo inyectado al insertar en audit_events');

        const rechazarFallaAudit = new RechazarResultadoUseCase(uowFallaAudit, dispRepo);

        await expect(
          rechazarFallaAudit.ejecutar(
            resultId,
            'Observación técnica válida que debe revertirse por fallo de auditoría',
            medico.usuario.id,
            ['VALIDADOR'],
            '127.0.0.1',
          ),
        ).rejects.toThrow('Fallo inyectado al insertar en audit_events');

        const estadoEnDb = await db.query<{
          status: string;
          version: number;
          hmac_signature: string | null;
          qr_payload: string | null;
          rejection_reason: string | null;
        }>(
          `SELECT status, version, hmac_signature, qr_payload, rejection_reason
           FROM diagnostic_results WHERE id = $1`,
          [resultId],
        );
        expect(estadoEnDb.rows[0]).toEqual({
          status: 'PENDIENTE_VALIDACION',
          version: 1,
          hmac_signature: null,
          qr_payload: null,
          rejection_reason: null,
        });

        const outboxHuerfanos = await db.query(
          `SELECT id FROM outbox WHERE payload->>'resultId' = $1`,
          [resultId],
        );
        expect(outboxHuerfanos.rowCount).toBe(0);
      });

      it('mantiene disponible el informe VALIDADO ante fallo SMTP en Outbox, reintenta hasta entregar el correo y responde 404 si falta el objeto físico en MinIO', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const emailPaciente = `pac.smtp.${randomUUID().slice(0, 8)}@hhrh.test`;
        const userPaciente = await crearUsuario('PACIENTE', emailPaciente);
        const paciente = await crearPaciente({ userId: userPaciente.id });
        const medico = await crearMedicoColegiado('VALIDADOR');

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);
        const { agent: pacAgent } = await autenticarAgente(userPaciente);
        const { agent: medAgent, csrf: medCsrf } = await autenticarAgente(medico.usuario);

        const pdfBytes = construirPdfSintetico('RESILIENCIA-SMTP-OUTBOX');
        const uploadRes = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'CRE-01')
          .field('examName', 'Creatinina Sérica')
          .attach('file', pdfBytes, { filename: 'cre.pdf', contentType: 'application/pdf' })
          .expect(201);
        const resultId = String(uploadRes.body.id);
        resultadosCreados.add(resultId);

        await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'APPROVE', expectedVersion: 1 })
          .expect(200);

        const transporterCaido = {
          sendMail: vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:1025')),
        } as unknown as Transporter;

        const workerConFalloSmtp = crearOutboxWorkerDePaciente(paciente.id, transporterCaido);
        await workerConFalloSmtp.procesar();

        const outboxFallido = await db.query<{
          id: string;
          status: string;
          attempts: number;
          last_error: string;
        }>(
          `SELECT id, status, attempts, last_error FROM outbox
           WHERE event_type = 'DIAGNOSTIC_RESULT_PUBLISHED' AND payload->>'resultId' = $1`,
          [resultId],
        );
        expect(outboxFallido.rows[0]?.status).toBe('PENDING');
        expect(outboxFallido.rows[0]?.attempts).toBeGreaterThanOrEqual(1);
        expect(outboxFallido.rows[0]?.last_error).toContain('ECONNREFUSED');

        const dlRes = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/${resultId}/download`)
          .expect(200);
        const bytesDescargados = Buffer.from(
          await (await fetch(String(dlRes.body.downloadUrl))).arrayBuffer(),
        );
        expect(bytesDescargados.equals(pdfBytes)).toBe(true);

        await db.query(
          "UPDATE outbox SET next_attempt_at = now() - interval '2 seconds' WHERE id = $1",
          [outboxFallido.rows[0]!.id],
        );
        await crearOutboxWorkerDePaciente(paciente.id).procesar();

        const outboxRecuperado = await db.query<{ status: string }>(
          'SELECT status FROM outbox WHERE id = $1',
          [outboxFallido.rows[0]!.id],
        );
        expect(outboxRecuperado.rows[0]?.status).toBe('SENT');
        const correos = await buscarCorreosMailHogPara(emailPaciente);
        expect(correos.length).toBeGreaterThanOrEqual(1);

        const rowKey = await db.query<{ report_file_key: string }>(
          'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        await minioClient.removeObject(BUCKET_DIAGNOSTICS, rowKey.rows[0]!.report_file_key);
        await pacAgent.get(`${PREFIJO}/diagnostics/results/${resultId}/download`).expect(404);
      });
    });

    describe('5. Conflictos Reales de Concurrencia y Unidad de Trabajo Obligatoria (PASO 4: A, B, C, D)', () => {
      it('A. Dos rectificaciones simultáneas del mismo resultado con archivos distintos e intercalación controlada: una confirma versión 2 (200) y otra recibe 409 sin sobrescribir ni borrar el archivo ganador', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const userPaciente = await crearUsuario('PACIENTE');
        const paciente = await crearPaciente({ userId: userPaciente.id });
        const medico = await crearMedicoColegiado('VALIDADOR');

        const { agent: labAgent1, csrf: labCsrf1 } = await autenticarAgente(techLab);
        const { agent: labAgent2, csrf: labCsrf2 } = await autenticarAgente(techLab);
        const { agent: medAgent, csrf: medCsrf } = await autenticarAgente(medico.usuario);
        const { agent: pacAgent } = await autenticarAgente(userPaciente);

        const pdfInicial = construirPdfSintetico('INICIAL-V1-CARRERA');
        const creado = await labAgent1
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf1)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'CAR-A01')
          .field('examName', 'Electrolitos Séricos')
          .attach('file', pdfInicial, { filename: 'v1.pdf', contentType: 'application/pdf' })
          .expect(201);
        const resultId = String(creado.body.id);
        resultadosCreados.add(resultId);

        const filaV1 = await db.query<{ report_file_key: string }>(
          'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        const claveInicialV1 = filaV1.rows[0]!.report_file_key;

        const pdfConcurrenteA = construirPdfSintetico('RECTIFICACION-CONCURRENTE-A', 5120);
        const pdfConcurrenteB = construirPdfSintetico('RECTIFICACION-CONCURRENTE-B', 7168);
        const hashA = sha256Hex(pdfConcurrenteA);
        const hashB = sha256Hex(pdfConcurrenteB);

        // Barrera determinista: retiene ambas solicitudes exactamente después de leer versión=1 y subir sus propios objetos a MinIO,
        // liberándolas al mismo tiempo hacia DiagnosticsUnitOfWork.
        const ambasSubidasListas = crearDeferred<void>();
        const clavesPorContenido = new Map<string, string>();
        let subidasEnBarrera = 0;
        const uploadOriginal = storageAdapter.uploadFile.bind(storageAdapter);

        const spyUpload = vi
          .spyOn(storageAdapter, 'uploadFile')
          .mockImplementation(async (key: string, buffer: Buffer, mimeType: string) => {
            await uploadOriginal(key, buffer, mimeType);
            clavesMinioExtra.add(key);
            if (key.includes(`/${resultId}/`)) {
              clavesPorContenido.set(sha256Hex(buffer), key);
              subidasEnBarrera += 1;
              if (subidasEnBarrera === 2) {
                ambasSubidasListas.resolve();
              }
              await ambasSubidasListas.promise;
            }
          });

        let respA!: request.Response;
        let respB!: request.Response;
        try {
          [respA, respB] = await Promise.all([
            labAgent1
              .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
              .set('x-csrf-token', labCsrf1)
              .field('expectedVersion', '1')
              .attach('file', pdfConcurrenteA, {
                filename: 'rect-a.pdf',
                contentType: 'application/pdf',
              }),
            labAgent2
              .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
              .set('x-csrf-token', labCsrf2)
              .field('expectedVersion', '1')
              .attach('file', pdfConcurrenteB, {
                filename: 'rect-b.pdf',
                contentType: 'application/pdf',
              }),
          ]);
        } finally {
          spyUpload.mockRestore();
        }

        // Claves generadas por operación deben ser distintas
        const claveA = clavesPorContenido.get(hashA)!;
        const claveB = clavesPorContenido.get(hashB)!;
        expect(claveA).toBeDefined();
        expect(claveB).toBeDefined();
        expect(claveA).not.toBe(claveB);

        // Resultado contractual: exactamente una confirma 200 (versión 2) y la otra es rechazada con 409 Conflict
        const estados = [respA.status, respB.status].sort((x, y) => x - y);
        expect(estados).toEqual([200, 409]);

        const ganadora = respA.status === 200 ? respA : respB;
        const esGanadoraA = respA.status === 200;
        const bytesGanadores = esGanadoraA ? pdfConcurrenteA : pdfConcurrenteB;
        const hashGanador = esGanadoraA ? hashA : hashB;
        const claveGanadora = esGanadoraA ? claveA : claveB;
        const clavePerdedora = esGanadoraA ? claveB : claveA;

        expect(ganadora.body.version).toBe(2);
        expect(ganadora.body.hashSha256).toBe(hashGanador);

        // Verificar en PostgreSQL correspondencia exacta de versión, clave S3 y hash SHA-256
        const filaPostCarrera = await db.query<{
          version: number;
          report_file_key: string;
          report_hash_sha256: string;
        }>(
          'SELECT version, report_file_key, report_hash_sha256 FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        expect(filaPostCarrera.rows[0]).toEqual({
          version: 2,
          report_file_key: claveGanadora,
          report_hash_sha256: hashGanador,
        });

        // Tanto el borrador sustituido v1 como el objeto de la operación perdedora fueron eliminados de MinIO; el ganador sigue intacto
        const statGanador = await minioClient.statObject(BUCKET_DIAGNOSTICS, claveGanadora);
        expect(statGanador.size).toBe(bytesGanadores.length);
        await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, clavePerdedora)).rejects.toThrow();
        await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, claveInicialV1)).rejects.toThrow();

        // Tras aprobar, la descarga entrega el binario exacto de la rectificación ganadora
        await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'APPROVE', expectedVersion: 2 })
          .expect(200);

        const dlRes = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/${resultId}/download`)
          .expect(200);
        const descargado = Buffer.from(
          await (await fetch(String(dlRes.body.downloadUrl))).arrayBuffer(),
        );
        expect(descargado.equals(bytesGanadores)).toBe(true);
        expect(sha256Hex(descargado)).toBe(hashGanador);
      });

      it('B. Una rectificación falla en transacción y otra se confirma concurrentemente: la limpieza compensatoria de la fallida no elimina el archivo confirmado ni deja referencias rotas', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const paciente = await crearPaciente();

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);
        const creado = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'HEMATOLOGIA')
          .field('examCode', 'CAR-B01')
          .field('examName', 'Tiempo de Protrombina')
          .attach('file', construirPdfSintetico('INICIAL-ESCENARIO-B'), {
            filename: 'b-v1.pdf',
            contentType: 'application/pdf',
          })
          .expect(201);
        const resultId = String(creado.body.id);
        resultadosCreados.add(resultId);

        const pdfFallido = construirPdfSintetico('RECTIFICACION-FALLIDA-B', 4608);
        const pdfConfirmado = construirPdfSintetico('RECTIFICACION-CONFIRMADA-B', 6656);
        const hashFallido = sha256Hex(pdfFallido);
        const hashConfirmado = sha256Hex(pdfConfirmado);

        const ambasSubieron = crearDeferred<void>();
        const confirmadaTermino = crearDeferred<void>();
        const clavesSubidas = new Map<string, string>();
        let conteoSubidas = 0;

        const uploadOriginal = storageAdapter.uploadFile.bind(storageAdapter);
        const deleteOriginal = storageAdapter.deleteFile.bind(storageAdapter);

        const spyUpload = vi
          .spyOn(storageAdapter, 'uploadFile')
          .mockImplementation(async (key: string, buffer: Buffer, mimeType: string) => {
            await uploadOriginal(key, buffer, mimeType);
            clavesMinioExtra.add(key);
            if (key.includes(`/${resultId}/`)) {
              clavesSubidas.set(sha256Hex(buffer), key);
              conteoSubidas += 1;
              if (conteoSubidas === 2) {
                ambasSubieron.resolve();
              }
              await ambasSubieron.promise;
            }
          });

        // Forzar que la limpieza compensatoria de la operación fallida ocurra DESPUÉS del commit de la operación exitosa
        const spyDelete = vi
          .spyOn(storageAdapter, 'deleteFile')
          .mockImplementation(async (key: string) => {
            const claveFallidaActual = clavesSubidas.get(hashFallido);
            if (claveFallidaActual && key === claveFallidaActual) {
              await confirmadaTermino.promise;
            }
            await deleteOriginal(key);
          });

        const uowFallaEnAuditoria: DiagnosticsUnitOfWork = {
          execute<T>(id: string, op: (tx: DiagnosticsTransaction) => Promise<T>): Promise<T> {
            return diagnosticsUoW.execute(id, (tx) =>
              op({
                ...tx,
                auditoria: {
                  append: () =>
                    Promise.reject(new Error('Fallo de base de datos en rectificación B1')),
                },
              }),
            );
          },
        };

        const rectificarConFallo = new RectificarResultadoDiagnosticoUseCase(
          uowFallaEnAuditoria,
          diagnosticsRepo,
          storageAdapter,
        );
        const rectificarReal = app.get(RectificarResultadoDiagnosticoUseCase);

        try {
          const promesaFallida = rectificarConFallo.ejecutar({
            resultId,
            expectedServiceType: 'LABORATORIO',
            expectedVersion: 1,
            reportPdfBuffer: pdfFallido,
            reportFileName: 'fallido.pdf',
            actorUserId: techLab.id,
            actorRoles: ['LABORATORIO'],
            ipOrigin: '127.0.0.1',
          });

          const promesaConfirmada = rectificarReal
            .ejecutar({
              resultId,
              expectedServiceType: 'LABORATORIO',
              expectedVersion: 1,
              reportPdfBuffer: pdfConfirmado,
              reportFileName: 'confirmado.pdf',
              actorUserId: techLab.id,
              actorRoles: ['LABORATORIO'],
              ipOrigin: '127.0.0.1',
            })
            .finally(() => {
              confirmadaTermino.resolve();
            });

          const [resFallida, resConfirmada] = await Promise.allSettled([
            promesaFallida,
            promesaConfirmada,
          ]);

          expect(resFallida.status).toBe('rejected');
          expect(resConfirmada.status).toBe('fulfilled');
          if (resConfirmada.status === 'fulfilled') {
            expect(resConfirmada.value.version).toBe(2);
            expect(resConfirmada.value.hashSha256).toBe(hashConfirmado);
          }
        } finally {
          confirmadaTermino.resolve();
          spyUpload.mockRestore();
          spyDelete.mockRestore();
        }

        const claveFallida = clavesSubidas.get(hashFallido)!;
        const claveConfirmada = clavesSubidas.get(hashConfirmado)!;
        expect(claveFallida).not.toBe(claveConfirmada);

        // El objeto fallido fue borrado, pero el objeto confirmado sigue disponible en MinIO y referenciado en PostgreSQL
        await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, claveFallida)).rejects.toThrow();
        const statConfirmado = await minioClient.statObject(BUCKET_DIAGNOSTICS, claveConfirmada);
        expect(statConfirmado.size).toBe(pdfConfirmado.length);

        const filaDb = await db.query<{
          version: number;
          report_file_key: string;
          report_hash_sha256: string;
        }>(
          'SELECT version, report_file_key, report_hash_sha256 FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        expect(filaDb.rows[0]).toEqual({
          version: 2,
          report_file_key: claveConfirmada,
          report_hash_sha256: hashConfirmado,
        });
      });

      it('C1. Rectificación y aprobación concurrentes (gana aprobación): la rectificación recibe 409 y no altera ni borra el archivo validado', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const userPaciente = await crearUsuario('PACIENTE');
        const paciente = await crearPaciente({ userId: userPaciente.id });
        const medico = await crearMedicoColegiado('VALIDADOR');

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);
        const { agent: medAgent, csrf: medCsrf } = await autenticarAgente(medico.usuario);
        const { agent: pacAgent } = await autenticarAgente(userPaciente);

        const pdfOriginalV1 = construirPdfSintetico('ORIGINAL-VALIDADO-C1', 5000);
        const hashOriginalV1 = sha256Hex(pdfOriginalV1);

        const creado = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'CAR-C01')
          .field('examName', 'Ácido Úrico')
          .attach('file', pdfOriginalV1, { filename: 'c1-v1.pdf', contentType: 'application/pdf' })
          .expect(201);
        const resultId = String(creado.body.id);
        resultadosCreados.add(resultId);

        const filaV1 = await db.query<{ report_file_key: string }>(
          'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        const claveValidadaV1 = filaV1.rows[0]!.report_file_key;

        const pdfRectTardio = construirPdfSintetico('INTENTO-RECTIFICAR-TRAS-APROBAR-C1', 6000);
        const rectSubioAMinio = crearDeferred<void>();
        const aprobacionConfirmada = crearDeferred<void>();
        let claveRectTardia = '';

        const uploadOriginal = storageAdapter.uploadFile.bind(storageAdapter);
        const spyUpload = vi
          .spyOn(storageAdapter, 'uploadFile')
          .mockImplementation(async (key: string, buffer: Buffer, mimeType: string) => {
            await uploadOriginal(key, buffer, mimeType);
            clavesMinioExtra.add(key);
            if (key.includes(`/${resultId}/`)) {
              claveRectTardia = key;
              rectSubioAMinio.resolve();
              await aprobacionConfirmada.promise;
            }
          });

        try {
          const promesaRect = labAgent
            .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
            .set('x-csrf-token', labCsrf)
            .field('expectedVersion', '1')
            .attach('file', pdfRectTardio, {
              filename: 'c1-tardio.pdf',
              contentType: 'application/pdf',
            })
            .then((res) => res);

          // Esperar a que la rectificación haya superado la lectura previa (PENDIENTE_VALIDACION, v1) y subido su objeto a MinIO
          await rectSubioAMinio.promise;

          // Ahora el médico aprueba y confirma en PostgreSQL antes de que la rectificación adquiera el candado transaccional
          const resApprove = await medAgent
            .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
            .set('x-csrf-token', medCsrf)
            .send({ action: 'APPROVE', expectedVersion: 1 })
            .expect(200);
          expect(resApprove.body.status).toBe('VALIDADO');
          expect(resApprove.body.version).toBe(2);

          aprobacionConfirmada.resolve();

          const resRect = await promesaRect;
          expect(resRect.status).toBe(409);
        } finally {
          aprobacionConfirmada.resolve();
          spyUpload.mockRestore();
        }

        // El objeto de la rectificación rechazada fue limpiado y el archivo validado permanece intacto en MinIO y PostgreSQL
        expect(claveRectTardia).not.toBe('');
        await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, claveRectTardia)).rejects.toThrow();
        const statValidado = await minioClient.statObject(BUCKET_DIAGNOSTICS, claveValidadaV1);
        expect(statValidado.size).toBe(pdfOriginalV1.length);

        const dlRes = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/${resultId}/download`)
          .expect(200);
        const bytesDescargados = Buffer.from(
          await (await fetch(String(dlRes.body.downloadUrl))).arrayBuffer(),
        );
        expect(bytesDescargados.equals(pdfOriginalV1)).toBe(true);
        expect(sha256Hex(bytesDescargados)).toBe(hashOriginalV1);
      });

      it('C2. Rectificación y aprobación concurrentes (gana rectificación): rechaza aprobación con versión obsoleta (409) y al aprobar sin fijar versión obsoleta firma exactamente la versión vigente rectificada', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const userPaciente = await crearUsuario('PACIENTE');
        const paciente = await crearPaciente({ userId: userPaciente.id });
        const medico = await crearMedicoColegiado('VALIDADOR');

        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);
        const { agent: medAgent, csrf: medCsrf } = await autenticarAgente(medico.usuario);
        const { agent: pacAgent } = await autenticarAgente(userPaciente);

        const pdfV1 = construirPdfSintetico('BORRADOR-INICIAL-C2', 4200);
        const creado = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'CAR-C02')
          .field('examName', 'Bilirrubina Total y Fraccionada')
          .attach('file', pdfV1, { filename: 'c2-v1.pdf', contentType: 'application/pdf' })
          .expect(201);
        const resultId = String(creado.body.id);
        resultadosCreados.add(resultId);

        const pdfRectificadoV2 = construirPdfSintetico('VERSION-VIGENTE-GANADORA-C2', 6400);
        const hashV2 = sha256Hex(pdfRectificadoV2);

        // Retener la consulta de médico de la aprobación mientras la rectificación confirma versión=2 en PostgreSQL
        const dispRepo = app.get<{ findDoctorByUserId: (uid: string) => Promise<unknown> }>(
          'DisponibilidadRepository',
        );
        const findDoctorOriginal = dispRepo.findDoctorByUserId.bind(dispRepo);
        const aprobacionEnVuelo = crearDeferred<void>();
        const rectificacionConfirmada = crearDeferred<void>();
        let interceptarPrimeraAprobacion = true;

        const spyFindDoctor = vi
          .spyOn(dispRepo, 'findDoctorByUserId')
          .mockImplementation(async (uid: string) => {
            const doc = await findDoctorOriginal(uid);
            if (interceptarPrimeraAprobacion && uid === medico.usuario.id) {
              interceptarPrimeraAprobacion = false;
              aprobacionEnVuelo.resolve();
              await rectificacionConfirmada.promise;
            }
            return doc;
          });

        try {
          // 1) Aprobación concurrente con expectedVersion=1 iniciada antes del commit de la rectificación -> debe recibir 409 porque ganó la rectificación (v2)
          const promesaApproveStale = medAgent
            .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
            .set('x-csrf-token', medCsrf)
            .send({ action: 'APPROVE', expectedVersion: 1 })
            .then((res) => res);

          await aprobacionEnVuelo.promise;

          const resRect = await labAgent
            .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
            .set('x-csrf-token', labCsrf)
            .field('expectedVersion', '1')
            .attach('file', pdfRectificadoV2, {
              filename: 'c2-v2.pdf',
              contentType: 'application/pdf',
            })
            .expect(200);
          expect(resRect.body.version).toBe(2);
          expect(resRect.body.hashSha256).toBe(hashV2);

          rectificacionConfirmada.resolve();

          const resApproveStale = await promesaApproveStale;
          expect(resApproveStale.status).toBe(409);
        } finally {
          rectificacionConfirmada.resolve();
          spyFindDoctor.mockRestore();
        }

        // 2) Aprobación sobre la versión vigente (sin expectedVersion obsoleta) firma criptográficamente el binario v2 vigente
        const resApproveVigente = await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${resultId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'APPROVE' })
          .expect(200);

        expect(resApproveVigente.body.status).toBe('VALIDADO');
        expect(resApproveVigente.body.version).toBe(3);
        expect(resApproveVigente.body.qrPayload).toBe(
          `HHRH|DOC|${resultId}|${medico.cmpNumber.toUpperCase()}|${hashV2}`,
        );

        const dlRes = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/${resultId}/download`)
          .expect(200);
        const bytesDescargados = Buffer.from(
          await (await fetch(String(dlRes.body.downloadUrl))).arrayBuffer(),
        );
        expect(bytesDescargados.equals(pdfRectificadoV2)).toBe(true);
        expect(sha256Hex(bytesDescargados)).toBe(hashV2);
      });

      it('D. La ausencia de DiagnosticsUnitOfWork provoca fallo inmediato de resolución de dependencias antes de cualquier escritura', async () => {
        const uploadSpy = vi.fn();

        for (const UseCaseClass of [
          CargarResultadoLaboratorioUseCase,
          CargarEstudioImagenesUseCase,
          RectificarResultadoDiagnosticoUseCase,
          AprobarResultadoUseCase,
          RechazarResultadoUseCase,
        ]) {
          await expect(
            Test.createTestingModule({
              providers: [
                UseCaseClass,
                { provide: 'StoragePort', useValue: { uploadFile: uploadSpy } },
                { provide: PACIENTE_PORT, useValue: {} },
                { provide: 'DiagnosticsRepository', useValue: {} },
                { provide: 'DisponibilidadRepository', useValue: {} },
                { provide: ConfigService, useValue: { get: () => 'x'.repeat(32) } },
                // DIAGNOSTICS_UNIT_OF_WORK omitido deliberadamente
              ],
            }).compile(),
          ).rejects.toThrow(/DiagnosticsUnitOfWork/);
        }

        expect(uploadSpy).not.toHaveBeenCalled();
      });
    });

    describe('6. Regresión de Integridad de Archivos en Rectificación: Etapas Pre-Commit vs Post-Commit (A, B, C, D)', () => {
      async function leerObjetoMinioCompleto(key: string): Promise<Buffer> {
        const stream = await minioClient.getObject(BUCKET_DIAGNOSTICS, key);
        const chunks: Buffer[] = [];
        for await (const raw of stream) {
          chunks.push(Buffer.isBuffer(raw) ? raw : Buffer.from(raw as Uint8Array));
        }
        return Buffer.concat(chunks);
      }

      it('A. Fallo en findById después del commit: conserva versión confirmada en PostgreSQL, mantiene intacto el archivo nuevo en MinIO y jamás intenta compensarlo', async () => {
        const techLab = await crearUsuario('LABORATORIO');
        const paciente = await crearPaciente();
        const { agent: labAgent, csrf: labCsrf } = await autenticarAgente(techLab);

        const pdfV1 = construirPdfSintetico('REGRESION-A-V1', 4096);
        const creado = await labAgent
          .post(`${PREFIJO}/diagnostics/laboratory/results`)
          .set('x-csrf-token', labCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('area', 'BIOQUIMICA')
          .field('examCode', 'REG-A01')
          .field('examName', 'Perfil Renal A')
          .attach('file', pdfV1, { filename: 'reg-a-v1.pdf', contentType: 'application/pdf' })
          .expect(201);
        const resultId = String(creado.body.id);
        resultadosCreados.add(resultId);

        const filaV1 = await db.query<{ report_file_key: string }>(
          'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        // Registrar clave sustituida para limpieza final del entorno de pruebas
        clavesMinioExtra.add(filaV1.rows[0]!.report_file_key);

        const pdfV2 = construirPdfSintetico('REGRESION-A-V2-VIGENTE', 6144);
        const hashV2 = sha256Hex(pdfV2);

        const findByIdOriginal = diagnosticsRepo.findById.bind(diagnosticsRepo);
        let llamadasReadRepoFindById = 0;
        const spyFindById = vi
          .spyOn(diagnosticsRepo, 'findById')
          .mockImplementation((id: string) => {
            if (id === resultId) {
              llamadasReadRepoFindById += 1;
              // Llamada 1: validación preliminar antes de subir; Llamada 2: lectura post-commit en limpieza
              if (llamadasReadRepoFindById === 2) {
                return Promise.reject(new Error('Fallo inyectado en findById post-commit'));
              }
            }
            return findByIdOriginal(id);
          });

        const clavesEliminadas: string[] = [];
        const deleteOriginal = storageAdapter.deleteFile.bind(storageAdapter);
        const spyDelete = vi
          .spyOn(storageAdapter, 'deleteFile')
          .mockImplementation(async (key: string) => {
            clavesEliminadas.push(key);
            await deleteOriginal(key);
          });

        const rectificarUseCase = app.get(RectificarResultadoDiagnosticoUseCase);
        const advertenciasRegistradas: string[] = [];
        const warnOriginal = rectificarUseCase['logger'].warn.bind(rectificarUseCase['logger']);
        const spyLoggerWarn = vi
          .spyOn(rectificarUseCase['logger'], 'warn')
          .mockImplementation((message: unknown, ...optionalParams: unknown[]) => {
            advertenciasRegistradas.push(String(message));
            warnOriginal(message, ...(optionalParams as [string?]));
          });

        let rectRes!: request.Response;
        try {
          rectRes = await labAgent
            .put(`${PREFIJO}/diagnostics/laboratory/results/${resultId}/file`)
            .set('x-csrf-token', labCsrf)
            .field('expectedVersion', '1')
            .attach('file', pdfV2, { filename: 'reg-a-v2.pdf', contentType: 'application/pdf' })
            .expect(200);
        } finally {
          spyFindById.mockRestore();
          spyDelete.mockRestore();
          spyLoggerWarn.mockRestore();
        }

        expect(llamadasReadRepoFindById).toBe(2);
        expect(rectRes.body.version).toBe(2);
        expect(rectRes.body.hashSha256).toBe(hashV2);

        const filaV2 = await db.query<{
          version: number;
          report_file_key: string;
          report_hash_sha256: string;
        }>(
          'SELECT version, report_file_key, report_hash_sha256 FROM diagnostic_results WHERE id = $1',
          [resultId],
        );
        const claveNuevaV2 = filaV2.rows[0]!.report_file_key;
        expect(filaV2.rows[0]).toEqual({
          version: 2,
          report_file_key: claveNuevaV2,
          report_hash_sha256: hashV2,
        });

        // Nunca se intentó eliminar el archivo nuevo vigente ni ningún otro como compensación
        expect(clavesEliminadas).not.toContain(claveNuevaV2);
        expect(clavesEliminadas).toHaveLength(0);
        expect(
          advertenciasRegistradas.some((m) =>
            m.includes('Falló la consulta de verificación post-commit'),
          ),
        ).toBe(true);

        // El archivo nuevo permanece íntegro en MinIO con bytes y SHA-256 idénticos
        const bytesEnMinio = await leerObjetoMinioCompleto(claveNuevaV2);
        expect(bytesEnMinio.equals(pdfV2)).toBe(true);
        expect(sha256Hex(bytesEnMinio)).toBe(hashV2);
      });

      it('B. Fallo en findAssetsByResultId después del commit: conserva estudio e imágenes confirmadas en PostgreSQL y MinIO sin compensar archivos vigentes', async () => {
        const techImg = await crearUsuario('IMAGENES');
        const paciente = await crearPaciente();
        const { agent: imgAgent, csrf: imgCsrf } = await autenticarAgente(techImg);

        const reportV1 = construirPdfSintetico('REGRESION-B-REP-V1', 4096);
        const pngV1 = construirPngSintetico('REGRESION-B-IMG-V1', 2048);

        const creado = await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'RAYOS_X')
          .field('studyCode', 'REG-B01')
          .field('studyName', 'Radiografía Regresión B')
          .attach('report', reportV1, { filename: 'b-v1.pdf', contentType: 'application/pdf' })
          .attach('images', pngV1, { filename: 'b-v1.png', contentType: 'image/png' })
          .expect(201);
        const studyId = String(creado.body.id);
        resultadosCreados.add(studyId);

        const prevRep = await db.query<{ report_file_key: string }>(
          'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
          [studyId],
        );
        const prevAssets = await db.query<{ file_key: string }>(
          'SELECT file_key FROM diagnostic_study_assets WHERE result_id = $1',
          [studyId],
        );
        clavesMinioExtra.add(prevRep.rows[0]!.report_file_key);
        for (const a of prevAssets.rows) clavesMinioExtra.add(a.file_key);

        const reportV2 = construirPdfSintetico('REGRESION-B-REP-V2-VIGENTE', 5632);
        const pngV2 = construirPngSintetico('REGRESION-B-IMG-V2-VIGENTE', 3072);
        const hashReportV2 = sha256Hex(reportV2);
        const hashPngV2 = sha256Hex(pngV2);

        const findAssetsOriginal = diagnosticsRepo.findAssetsByResultId.bind(diagnosticsRepo);
        let llamadasPostCommitAssets = 0;
        const spyFindAssets = vi
          .spyOn(diagnosticsRepo, 'findAssetsByResultId')
          .mockImplementation((id: string) => {
            if (id === studyId) {
              llamadasPostCommitAssets += 1;
              return Promise.reject(
                new Error('Fallo inyectado en findAssetsByResultId post-commit'),
              );
            }
            return findAssetsOriginal(id);
          });

        const clavesEliminadas: string[] = [];
        const deleteOriginal = storageAdapter.deleteFile.bind(storageAdapter);
        const spyDelete = vi
          .spyOn(storageAdapter, 'deleteFile')
          .mockImplementation(async (key: string) => {
            clavesEliminadas.push(key);
            await deleteOriginal(key);
          });

        const rectificarUseCase = app.get(RectificarResultadoDiagnosticoUseCase);
        const advertenciasRegistradas: string[] = [];
        const warnOriginal = rectificarUseCase['logger'].warn.bind(rectificarUseCase['logger']);
        const spyLoggerWarn = vi
          .spyOn(rectificarUseCase['logger'], 'warn')
          .mockImplementation((message: unknown, ...optionalParams: unknown[]) => {
            advertenciasRegistradas.push(String(message));
            warnOriginal(message, ...(optionalParams as [string?]));
          });

        let rectRes!: request.Response;
        try {
          rectRes = await imgAgent
            .put(`${PREFIJO}/diagnostics/imaging/studies/${studyId}/file`)
            .set('x-csrf-token', imgCsrf)
            .field('expectedVersion', '1')
            .attach('report', reportV2, { filename: 'b-v2.pdf', contentType: 'application/pdf' })
            .attach('images', pngV2, { filename: 'b-v2.png', contentType: 'image/png' })
            .expect(200);
        } finally {
          spyFindAssets.mockRestore();
          spyDelete.mockRestore();
          spyLoggerWarn.mockRestore();
        }

        expect(llamadasPostCommitAssets).toBe(1);
        expect(rectRes.body.version).toBe(2);
        expect(rectRes.body.hashSha256).toBe(hashReportV2);
        expect(rectRes.body.assetsCount).toBe(1);

        const filaV2 = await db.query<{
          version: number;
          report_file_key: string;
          report_hash_sha256: string;
        }>(
          'SELECT version, report_file_key, report_hash_sha256 FROM diagnostic_results WHERE id = $1',
          [studyId],
        );
        const assetsV2 = await db.query<{ file_key: string; hash_sha256: string }>(
          'SELECT file_key, hash_sha256 FROM diagnostic_study_assets WHERE result_id = $1',
          [studyId],
        );
        const claveReporteV2 = filaV2.rows[0]!.report_file_key;
        const claveAssetV2 = assetsV2.rows[0]!.file_key;

        expect(filaV2.rows[0]?.version).toBe(2);
        expect(filaV2.rows[0]?.report_hash_sha256).toBe(hashReportV2);
        expect(assetsV2.rows[0]?.hash_sha256).toBe(hashPngV2);

        expect(clavesEliminadas).not.toContain(claveReporteV2);
        expect(clavesEliminadas).not.toContain(claveAssetV2);
        expect(clavesEliminadas).toHaveLength(0);
        expect(
          advertenciasRegistradas.some((m) =>
            m.includes('Falló la consulta de verificación post-commit'),
          ),
        ).toBe(true);

        const bytesRepEnMinio = await leerObjetoMinioCompleto(claveReporteV2);
        const bytesImgEnMinio = await leerObjetoMinioCompleto(claveAssetV2);
        expect(bytesRepEnMinio.equals(reportV2)).toBe(true);
        expect(sha256Hex(bytesRepEnMinio)).toBe(hashReportV2);
        expect(bytesImgEnMinio.equals(pngV2)).toBe(true);
        expect(sha256Hex(bytesImgEnMinio)).toBe(hashPngV2);
      });

      it('C. Fallo al eliminar un archivo anterior sustituido después del commit: registra advertencia, conserva intactos los nuevos archivos vigentes y nunca los compensa', async () => {
        const techImg = await crearUsuario('IMAGENES');
        const userPaciente = await crearUsuario('PACIENTE');
        const paciente = await crearPaciente({ userId: userPaciente.id });
        const medico = await crearMedicoColegiado('MEDICO', 'IMAGENES');

        const { agent: imgAgent, csrf: imgCsrf } = await autenticarAgente(techImg);
        const { agent: medAgent, csrf: medCsrf } = await autenticarAgente(medico.usuario);
        const { agent: pacAgent } = await autenticarAgente(userPaciente);

        const reportV1 = construirPdfSintetico('REGRESION-C-REP-V1', 4096);
        const pngV1 = construirPngSintetico('REGRESION-C-IMG-V1', 2048);

        const creado = await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'ECOGRAFIA')
          .field('studyCode', 'REG-C01')
          .field('studyName', 'Ecografía Regresión C')
          .attach('report', reportV1, { filename: 'c-v1.pdf', contentType: 'application/pdf' })
          .attach('images', pngV1, { filename: 'c-v1.png', contentType: 'image/png' })
          .expect(201);
        const studyId = String(creado.body.id);
        resultadosCreados.add(studyId);

        const prevRep = await db.query<{ report_file_key: string }>(
          'SELECT report_file_key FROM diagnostic_results WHERE id = $1',
          [studyId],
        );
        const prevAssets = await db.query<{ file_key: string }>(
          'SELECT file_key FROM diagnostic_study_assets WHERE result_id = $1',
          [studyId],
        );
        const claveRepAnterior = prevRep.rows[0]!.report_file_key;
        const claveAssetAnterior = prevAssets.rows[0]!.file_key;
        clavesMinioExtra.add(claveRepAnterior);
        clavesMinioExtra.add(claveAssetAnterior);

        const reportV2 = construirPdfSintetico('REGRESION-C-REP-V2-VIGENTE', 5500);
        const pngV2 = construirPngSintetico('REGRESION-C-IMG-V2-VIGENTE', 2800);
        const hashReportV2 = sha256Hex(reportV2);
        const hashPngV2 = sha256Hex(pngV2);

        const intentosDelete: string[] = [];
        const deleteOriginal = storageAdapter.deleteFile.bind(storageAdapter);
        const spyDelete = vi
          .spyOn(storageAdapter, 'deleteFile')
          .mockImplementation(async (key: string) => {
            intentosDelete.push(key);
            if (key === claveRepAnterior || key === claveAssetAnterior) {
              throw new Error('Fallo S3 controlado al eliminar borrador anterior sustituido');
            }
            await deleteOriginal(key);
          });

        const rectificarUseCase = app.get(RectificarResultadoDiagnosticoUseCase);
        const advertenciasRegistradas: string[] = [];
        const warnOriginal = rectificarUseCase['logger'].warn.bind(rectificarUseCase['logger']);
        const spyLoggerWarn = vi
          .spyOn(rectificarUseCase['logger'], 'warn')
          .mockImplementation((message: unknown, ...optionalParams: unknown[]) => {
            advertenciasRegistradas.push(String(message));
            warnOriginal(message, ...(optionalParams as [string?]));
          });

        let rectRes!: request.Response;
        try {
          rectRes = await imgAgent
            .put(`${PREFIJO}/diagnostics/imaging/studies/${studyId}/file`)
            .set('x-csrf-token', imgCsrf)
            .field('expectedVersion', '1')
            .attach('report', reportV2, { filename: 'c-v2.pdf', contentType: 'application/pdf' })
            .attach('images', pngV2, { filename: 'c-v2.png', contentType: 'image/png' })
            .expect(200);
        } finally {
          spyDelete.mockRestore();
          spyLoggerWarn.mockRestore();
        }

        expect(rectRes.body.version).toBe(2);
        expect(rectRes.body.hashSha256).toBe(hashReportV2);

        const filaV2 = await db.query<{ report_file_key: string; version: number }>(
          'SELECT report_file_key, version FROM diagnostic_results WHERE id = $1',
          [studyId],
        );
        const assetsV2 = await db.query<{ id: string; file_key: string }>(
          'SELECT id, file_key FROM diagnostic_study_assets WHERE result_id = $1',
          [studyId],
        );
        const claveReporteV2 = filaV2.rows[0]!.report_file_key;
        const claveAssetV2 = assetsV2.rows[0]!.file_key;

        expect(filaV2.rows[0]?.version).toBe(2);
        expect(intentosDelete).toEqual([claveRepAnterior, claveAssetAnterior]);
        expect(intentosDelete).not.toContain(claveReporteV2);
        expect(intentosDelete).not.toContain(claveAssetV2);
        expect(advertenciasRegistradas).toHaveLength(2);
        expect(
          advertenciasRegistradas.every((m) =>
            m.includes('No se pudo limpiar borrador sustituido'),
          ),
        ).toBe(true);

        // Validar y descargar informe + imagen para demostrar integridad completa extremo a extremo
        await medAgent
          .post(`${PREFIJO}/diagnostics/validation/${studyId}/validate`)
          .set('x-csrf-token', medCsrf)
          .send({ action: 'APPROVE', expectedVersion: 2 })
          .expect(200);

        const dlPdf = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/${studyId}/download`)
          .expect(200);
        const bytesPdf = Buffer.from(
          await (await fetch(String(dlPdf.body.downloadUrl))).arrayBuffer(),
        );
        expect(bytesPdf.equals(reportV2)).toBe(true);
        expect(sha256Hex(bytesPdf)).toBe(hashReportV2);

        const dlAsset = await pacAgent
          .get(`${PREFIJO}/diagnostics/results/${studyId}/assets/${assetsV2.rows[0]!.id}/download`)
          .expect(200);
        const bytesAsset = Buffer.from(
          await (await fetch(String(dlAsset.body.downloadUrl))).arrayBuffer(),
        );
        expect(bytesAsset.equals(pngV2)).toBe(true);
        expect(sha256Hex(bytesAsset)).toBe(hashPngV2);
      });

      it('D. Fallo dentro de la transacción antes del commit: PostgreSQL conserva el estado anterior, se compensan únicamente los archivos nuevos fallidos y el archivo anterior permanece intacto', async () => {
        const techImg = await crearUsuario('IMAGENES');
        const paciente = await crearPaciente();
        const { agent: imgAgent, csrf: imgCsrf } = await autenticarAgente(techImg);

        const reportV1 = construirPdfSintetico('REGRESION-D-REP-V1-INTACTO', 4500);
        const pngV1 = construirPngSintetico('REGRESION-D-IMG-V1-INTACTO', 2400);
        const hashRepV1 = sha256Hex(reportV1);
        const hashPngV1 = sha256Hex(pngV1);

        const creado = await imgAgent
          .post(`${PREFIJO}/diagnostics/imaging/studies`)
          .set('x-csrf-token', imgCsrf)
          .field('patientDocument', paciente.documentNumber)
          .field('modality', 'RAYOS_X')
          .field('studyCode', 'REG-D01')
          .field('studyName', 'Radiografía Regresión D')
          .attach('report', reportV1, { filename: 'd-v1.pdf', contentType: 'application/pdf' })
          .attach('images', pngV1, { filename: 'd-v1.png', contentType: 'image/png' })
          .expect(201);
        const studyId = String(creado.body.id);
        resultadosCreados.add(studyId);

        const filaAntes = await db.query<{
          version: number;
          status: string;
          report_file_key: string;
          report_hash_sha256: string;
        }>(
          'SELECT version, status, report_file_key, report_hash_sha256 FROM diagnostic_results WHERE id = $1',
          [studyId],
        );
        const assetsAntes = await db.query<{ file_key: string; hash_sha256: string }>(
          'SELECT file_key, hash_sha256 FROM diagnostic_study_assets WHERE result_id = $1',
          [studyId],
        );
        const claveRepV1 = filaAntes.rows[0]!.report_file_key;
        const claveAssetV1 = assetsAntes.rows[0]!.file_key;

        const uowFallaPreCommit: DiagnosticsUnitOfWork = {
          execute<T>(id: string, op: (tx: DiagnosticsTransaction) => Promise<T>): Promise<T> {
            return diagnosticsUoW.execute(id, (tx) =>
              op({
                ...tx,
                auditoria: {
                  append: () =>
                    Promise.reject(new Error('Fallo transaccional controlado antes del commit')),
                },
              }),
            );
          },
        };

        const clavesNuevasSubidas: string[] = [];
        const clavesCompensadas: string[] = [];
        const uploadOriginal = storageAdapter.uploadFile.bind(storageAdapter);
        const deleteOriginal = storageAdapter.deleteFile.bind(storageAdapter);

        const spyUpload = vi
          .spyOn(storageAdapter, 'uploadFile')
          .mockImplementation(async (key: string, buffer: Buffer, mimeType: string) => {
            await uploadOriginal(key, buffer, mimeType);
            clavesNuevasSubidas.push(key);
            clavesMinioExtra.add(key);
          });

        const spyDelete = vi
          .spyOn(storageAdapter, 'deleteFile')
          .mockImplementation(async (key: string) => {
            clavesCompensadas.push(key);
            await deleteOriginal(key);
          });

        const rectificarPreCommitFail = new RectificarResultadoDiagnosticoUseCase(
          uowFallaPreCommit,
          diagnosticsRepo,
          storageAdapter,
        );

        try {
          await expect(
            rectificarPreCommitFail.ejecutar({
              resultId: studyId,
              expectedServiceType: 'IMAGENES',
              expectedVersion: 1,
              reportPdfBuffer: construirPdfSintetico('INTENTO-FALLIDO-D-REP-V2', 5200),
              reportFileName: 'd-fallido.pdf',
              imagenes: [
                {
                  buffer: construirPngSintetico('INTENTO-FALLIDO-D-IMG-V2', 2600),
                  fileName: 'd-fallido.png',
                  mimeType: 'image/png',
                },
              ],
              actorUserId: techImg.id,
              actorRoles: ['IMAGENES'],
              ipOrigin: '127.0.0.1',
            }),
          ).rejects.toThrow('Fallo transaccional controlado antes del commit');
        } finally {
          spyUpload.mockRestore();
          spyDelete.mockRestore();
        }

        // PostgreSQL revirtió la transacción y conserva exactamente la versión 1 y las referencias anteriores
        const filaDespues = await db.query<{
          version: number;
          status: string;
          report_file_key: string;
          report_hash_sha256: string;
        }>(
          'SELECT version, status, report_file_key, report_hash_sha256 FROM diagnostic_results WHERE id = $1',
          [studyId],
        );
        const assetsDespues = await db.query<{ file_key: string; hash_sha256: string }>(
          'SELECT file_key, hash_sha256 FROM diagnostic_study_assets WHERE result_id = $1',
          [studyId],
        );
        expect(filaDespues.rows[0]).toEqual({
          version: 1,
          status: 'PENDIENTE_VALIDACION',
          report_file_key: claveRepV1,
          report_hash_sha256: hashRepV1,
        });
        expect(assetsDespues.rows).toEqual([
          { file_key: claveAssetV1, hash_sha256: hashPngV1 },
        ]);

        // Se compensaron exclusivamente los 2 objetos nuevos de la operación fallida y ninguno de los anteriores
        expect(clavesNuevasSubidas).toHaveLength(2);
        expect([...clavesCompensadas].sort()).toEqual([...clavesNuevasSubidas].sort());
        expect(clavesCompensadas).not.toContain(claveRepV1);
        expect(clavesCompensadas).not.toContain(claveAssetV1);

        for (const keyFallida of clavesNuevasSubidas) {
          await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, keyFallida)).rejects.toThrow();
        }

        // Los archivos anteriores v1 permanecen intactos en MinIO con bytes y SHA-256 originales
        const bytesRepV1 = await leerObjetoMinioCompleto(claveRepV1);
        const bytesAssetV1 = await leerObjetoMinioCompleto(claveAssetV1);
        expect(bytesRepV1.equals(reportV1)).toBe(true);
        expect(sha256Hex(bytesRepV1)).toBe(hashRepV1);
        expect(bytesAssetV1.equals(pngV1)).toBe(true);
        expect(sha256Hex(bytesAssetV1)).toBe(hashPngV1);
      });
    });
  },
);
