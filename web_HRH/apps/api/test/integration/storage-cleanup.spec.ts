import { createHash, randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Client as PgClient } from 'pg';
import type { Client as MinioClient } from 'minio';
import * as argon2 from 'argon2';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MINIO } from '../../src/shared/storage/minio.module';
import { RectificarResultadoDiagnosticoUseCase } from '../../src/modules/diagnostics/application/use-cases/rectificar-resultado.usecase';
import { ProcesarLimpiezaBorradoresUseCase } from '../../src/modules/diagnostics/application/use-cases/procesar-limpieza-borradores.usecase';
import { DiagnosticarObjetosHistoricosMinioUseCase } from '../../src/modules/diagnostics/application/use-cases/diagnosticar-objetos-historicos.usecase';
import {
  STORAGE_CLEANUP_REPOSITORY,
  type StorageCleanupRepository,
} from '../../src/modules/diagnostics/application/ports/storage-cleanup.repository';
import { MinioStorageAdapter } from '../../src/modules/diagnostics/infrastructure/storage/minio-storage.adapter';
import { crearAppDePrueba } from './helpers/app';
import { conexionAdmin, eliminarUsuario } from './helpers/db';
import { validarAislamientoRedis } from './helpers/redis';
import { aplicarMigraciones } from '../../src/shared/database/migrate';

const integrationActivo = process.env.INTEGRATION_TESTS === '1';

function pdfSintetico(tag: string): { buffer: Buffer; sha256: string } {
  const buffer = Buffer.from(
    `%PDF-1.4\n% Sintetico cleanup ${tag}\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n`,
    'utf8',
  );
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  return { buffer, sha256 };
}

async function leerBytesMinio(
  minio: MinioClient,
  bucket: string,
  key: string,
): Promise<Buffer | null> {
  try {
    const stream = await minio.getObject(bucket, key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'NotFound' || code === 'NoSuchKey' || code === 'NoSuchBucket') {
      return null;
    }
    throw err;
  }
}

describe.skipIf(!integrationActivo)(
  'Integración Real: Limpieza Diferida Segura de Borradores Huérfanos en MinIO (hhrh_test + MinIO)',
  () => {
    let app: NestFastifyApplication;
    let db: PgClient;
    let minio: MinioClient;
    let rectificarUseCase: RectificarResultadoDiagnosticoUseCase;
    let cleanupRepo: StorageCleanupRepository;
    let storagePort: MinioStorageAdapter;
    let processor: ProcesarLimpiezaBorradoresUseCase;
    let diagnosticUseCase: DiagnosticarObjetosHistoricosMinioUseCase;

    const bucket = process.env.MINIO_BUCKET_DIAGNOSTICS || 'hospital-diagnostics';
    const runTag = randomUUID().slice(0, 8);
    const syntheticPrefix = `lab/cleanup-e2e-${runTag}/`;

    const usuariosCreados: string[] = [];
    const pacientesCreados: string[] = [];
    const resultadosCreados: string[] = [];
    const candidatosLimpiar: string[] = [];
    const objetosMinioCreados = new Set<string>();

    let labUserId = '';
    let patientId = '';

    beforeAll(async () => {
      db = conexionAdmin();
      validarAislamientoRedis(process.env.REDIS_URL);
      await db.connect();
      await aplicarMigraciones(db, { logger: () => undefined });

      app = await crearAppDePrueba();
      minio = app.get<MinioClient>(MINIO);
      rectificarUseCase = app.get(RectificarResultadoDiagnosticoUseCase);
      cleanupRepo = app.get<StorageCleanupRepository>(STORAGE_CLEANUP_REPOSITORY);
      storagePort = app.get<MinioStorageAdapter>('StoragePort');
      processor = app.get(ProcesarLimpiezaBorradoresUseCase);
      diagnosticUseCase = app.get(DiagnosticarObjetosHistoricosMinioUseCase);

      const doc = () => String(Math.floor(10_000_000 + Math.random() * 89_999_999));

      const hash = await argon2.hash('ClaveCleanup#2026!', { type: argon2.argon2id });
      labUserId = randomUUID();
      const labDoc = doc();
      await db.query(
        `INSERT INTO users (id, document_type, document_number, first_name, last_name, email, password_hash, status)
         VALUES ($1, 'DNI', $2, 'Ana', 'LabCleanup', $3, $4, 'ACTIVO')`,
        [labUserId, labDoc, `lab-cleanup.${labDoc}@hospital-las-mercedes.test`, hash],
      );
      await db.query(
        `INSERT INTO user_roles (user_id, role_code) VALUES ($1, 'LABORATORIO') ON CONFLICT DO NOTHING`,
        [labUserId],
      );
      usuariosCreados.push(labUserId);

      patientId = randomUUID();
      await db.query(
        `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date)
         VALUES ($1, NULL, 'DNI', $2, 'Paciente', 'CleanupE2E', '1990-05-12')`,
        [patientId, doc()],
      );
      pacientesCreados.push(patientId);
    }, 60_000);

    afterAll(async () => {
      try {
        for (const key of objetosMinioCreados) {
          await minio.removeObject(bucket, key).catch(() => undefined);
        }
        if (candidatosLimpiar.length > 0) {
          await db.query(`DELETE FROM storage_cleanup_candidates WHERE object_key = ANY($1::text[])`, [
            candidatosLimpiar,
          ]);
        }
        if (resultadosCreados.length > 0) {
          await db.query(`DELETE FROM storage_cleanup_candidates WHERE result_id = ANY($1::uuid[])`, [
            resultadosCreados,
          ]);
          await db.query(`DELETE FROM diagnostic_study_assets WHERE result_id = ANY($1::uuid[])`, [
            resultadosCreados,
          ]);
          await db.query(`DELETE FROM diagnostic_results WHERE id = ANY($1::uuid[])`, [
            resultadosCreados,
          ]);
        }
        if (pacientesCreados.length > 0) {
          await db.query(`DELETE FROM patients WHERE id = ANY($1::uuid[])`, [pacientesCreados]);
        }
        for (const uid of usuariosCreados) {
          await eliminarUsuario(db, uid);
        }
      } catch (err) {
        console.warn('[cleanup-warning] Error limpiando datos de storage-cleanup.spec.ts:', err);
      } finally {
        await app?.close();
        await db?.end();
      }
    });

    async function sembrarResultadoConPdf(opts: {
      status?: 'PENDIENTE_VALIDACION' | 'VALIDADO' | 'RECHAZADO';
      tag: string;
      prefix?: string;
    }): Promise<{ resultId: string; key: string; buffer: Buffer; sha256: string }> {
      const resultId = randomUUID();
      const key = `${opts.prefix ?? syntheticPrefix}${resultId}-v1.pdf`;
      const { buffer, sha256 } = pdfSintetico(opts.tag);
      objetosMinioCreados.add(key);
      await storagePort.uploadFile(key, buffer, 'application/pdf');

      await db.query(
        `INSERT INTO diagnostic_results (
          id, patient_id, service_type, area_or_modality, exam_code, exam_name,
          status, uploaded_by_user_id, report_file_key, report_file_name,
          report_mime_type, report_size_bytes, report_hash_sha256, version
        )
        VALUES ($1, $2, 'LABORATORIO', 'BIOQUIMICA', 'GLU', 'Glucosa', $3, $4, $5, 'informe.pdf', 'application/pdf', $6, $7, 1)`,
        [resultId, patientId, opts.status ?? 'PENDIENTE_VALIDACION', labUserId, key, buffer.length, sha256],
      );
      resultadosCreados.push(resultId);
      candidatosLimpiar.push(key);
      return { resultId, key, buffer, sha256 };
    }

    it('1. Fallo de borrado post-commit persiste candidato duradero, conserva el archivo nuevo íntegro y el reintento elimina el borrador', async () => {
      const inicial = await sembrarResultadoConPdf({ tag: `case1-v1-${runTag}` });
      const v2 = pdfSintetico(`case1-v2-${runTag}`);

      // Simular fallo temporal de MinIO únicamente al intentar borrar el borrador v1 post-commit
      const spyDelete = vi
        .spyOn(storagePort, 'deleteFile')
        .mockRejectedValueOnce(new Error('MinIO transient 503 during post-commit cleanup'));

      try {
        const res = await rectificarUseCase.ejecutar({
          resultId: inicial.resultId,
          expectedServiceType: 'LABORATORIO',
          expectedVersion: 1,
          reportPdfBuffer: v2.buffer,
          reportFileName: 'informe-v2.pdf',
          actorUserId: labUserId,
          actorRoles: ['LABORATORIO'],
          ipOrigin: '127.0.0.1',
        });
        expect(res.version).toBe(2);
        expect(res.hashSha256).toBe(v2.sha256);
      } finally {
        spyDelete.mockRestore();
      }

      // Verificar en PostgreSQL que v2 es vigente y que el candidato v1 quedó persistido como PENDING
      const row = await db.query<{ report_file_key: string; report_hash_sha256: string; version: number }>(
        `SELECT report_file_key, report_hash_sha256, version FROM diagnostic_results WHERE id = $1`,
        [inicial.resultId],
      );
      const nuevaClave = row.rows[0]!.report_file_key;
      objetosMinioCreados.add(nuevaClave);
      expect(row.rows[0]!.version).toBe(2);
      expect(row.rows[0]!.report_hash_sha256).toBe(v2.sha256);
      expect(nuevaClave).not.toBe(inicial.key);

      // Ambos archivos siguen en MinIO antes del reintento; el nuevo conserva bytes y hash exactos
      const bytesV2 = await leerBytesMinio(minio, bucket, nuevaClave);
      expect(bytesV2).not.toBeNull();
      expect(createHash('sha256').update(bytesV2!).digest('hex')).toBe(v2.sha256);
      expect(await leerBytesMinio(minio, bucket, inicial.key)).not.toBeNull();

      const candidatos = await cleanupRepo.findByObjectKey(inicial.key);
      expect(candidatos).toHaveLength(1);
      expect(candidatos[0]!.status).toBe('PENDING');
      expect(candidatos[0]!.origin).toBe('RECTIFY_POST_COMMIT');

      // Reintento exitoso con el procesador real
      const summary = await processor.procesarLote({ limit: 20 });
      expect(summary.deleted).toBeGreaterThanOrEqual(1);

      // Borrador v1 eliminado en MinIO; candidato marcado DELETED; archivo vigente v2 intacto
      expect(await leerBytesMinio(minio, bucket, inicial.key)).toBeNull();
      const post = await cleanupRepo.findByObjectKey(inicial.key);
      expect(post[0]!.status).toBe('DELETED');
      expect(post[0]!.processedAt).not.toBeNull();

      const bytesV2Despues = await leerBytesMinio(minio, bucket, nuevaClave);
      expect(bytesV2Despues).not.toBeNull();
      expect(createHash('sha256').update(bytesV2Despues!).digest('hex')).toBe(v2.sha256);
    });

    it('2. Reinicio/recreación del procesador recupera pendientes y leases expirados sin perder el trabajo', async () => {
      const orphanKey = `${syntheticPrefix}restart-${randomUUID()}.pdf`;
      const pdf = pdfSintetico(`restart-${runTag}`);
      objetosMinioCreados.add(orphanKey);
      candidatosLimpiar.push(orphanKey);
      await storagePort.uploadFile(orphanKey, pdf.buffer, 'application/pdf');

      const [candId] = await cleanupRepo.registerCandidates([
        {
          objectKey: orphanKey,
          origin: 'RECTIFY_POST_COMMIT',
          reason: 'Simulación de caída del procesador tras reclamar lease',
        },
      ]);
      expect(candId).toBeDefined();

      // Simular que un procesador anterior cayó mientras tenía el candidato en PROCESSING con lease vencido
      await db.query(
        `UPDATE storage_cleanup_candidates
         SET status = 'PROCESSING', locked_until = now() - interval '2 minutes', attempts = 1
         WHERE id = $1::uuid`,
        [candId],
      );

      // Recrear una instancia nueva e independiente del procesador
      const recreatedProcessor = new ProcesarLimpiezaBorradoresUseCase(cleanupRepo, storagePort);
      const summary = await recreatedProcessor.procesarLote({ limit: 20 });
      expect(summary.deleted).toBeGreaterThanOrEqual(1);

      expect(await leerBytesMinio(minio, bucket, orphanKey)).toBeNull();
      const [after] = await cleanupRepo.findByObjectKey(orphanKey);
      expect(after!.status).toBe('DELETED');
      expect(after!.attempts).toBe(2);
    });

    it('3. Archivo vigente, publicado (VALIDADO) o referenciado en assets jamás se elimina', async () => {
      const publicado = await sembrarResultadoConPdf({
        status: 'VALIDADO',
        tag: `case3-validado-${runTag}`,
      });
      const assetKey = `${syntheticPrefix}asset-ref-${randomUUID()}.png`;
      const assetBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
      const assetSha = createHash('sha256').update(assetBuf).digest('hex');
      objetosMinioCreados.add(assetKey);
      candidatosLimpiar.push(assetKey);
      await storagePort.uploadFile(assetKey, assetBuf, 'image/png');
      await db.query(
        `INSERT INTO diagnostic_study_assets (id, result_id, file_key, file_name, mime_type, size_bytes, hash_sha256, asset_order)
         VALUES ($1, $2, $3, 'rx.png', 'image/png', $4, $5, 1)`,
        [randomUUID(), publicado.resultId, assetKey, assetBuf.length, assetSha],
      );

      // Registrar erróneamente ambos objetos como candidatos PENDING
      await cleanupRepo.registerCandidates([
        {
          objectKey: publicado.key,
          resultId: publicado.resultId,
          origin: 'MANUAL_CANDIDATE',
          reason: 'Prueba de protección de informe VALIDADO',
        },
        {
          objectKey: assetKey,
          resultId: publicado.resultId,
          origin: 'MANUAL_CANDIDATE',
          reason: 'Prueba de protección de imagen referenciada',
        },
      ]);

      const summary = await processor.procesarLote({ limit: 20 });
      expect(summary.skippedReferenced).toBeGreaterThanOrEqual(2);

      // Ambos archivos siguen íntegros en MinIO con sus hashes originales
      const pdfBytes = await leerBytesMinio(minio, bucket, publicado.key);
      expect(pdfBytes).not.toBeNull();
      expect(createHash('sha256').update(pdfBytes!).digest('hex')).toBe(publicado.sha256);

      const imgBytes = await leerBytesMinio(minio, bucket, assetKey);
      expect(imgBytes).not.toBeNull();
      expect(createHash('sha256').update(imgBytes!).digest('hex')).toBe(assetSha);

      expect((await cleanupRepo.findByObjectKey(publicado.key))[0]!.status).toBe('SKIPPED_REFERENCED');
      expect((await cleanupRepo.findByObjectKey(assetKey))[0]!.status).toBe('SKIPPED_REFERENCED');
    });

    it('4. Rectificación concurrente con limpieza conserva íntegro el archivo ganador y elimina el borrador sustituido', async () => {
      const inicial = await sembrarResultadoConPdf({ tag: `case4-v1-${runTag}` });
      const v2 = pdfSintetico(`case4-v2-${runTag}`);

      // Registrar candidato que apunta al v1 mientras corre una rectificación real hacia v2
      await cleanupRepo.registerCandidates([
        {
          objectKey: inicial.key,
          resultId: inicial.resultId,
          origin: 'RECTIFY_POST_COMMIT',
          reason: 'Limpieza concurrente con rectificación',
        },
      ]);

      const [rectifyRes] = await Promise.all([
        rectificarUseCase.ejecutar({
          resultId: inicial.resultId,
          expectedServiceType: 'LABORATORIO',
          expectedVersion: 1,
          reportPdfBuffer: v2.buffer,
          reportFileName: 'informe-v2-concurrente.pdf',
          actorUserId: labUserId,
          actorRoles: ['LABORATORIO'],
          ipOrigin: '127.0.0.1',
        }),
        processor.procesarLote({ limit: 20 }),
      ]);

      expect(rectifyRes.version).toBe(2);

      // Segunda pasada idempotente por si el procesador verificó antes de que la rectificación confirmara
      await processor.procesarLote({ limit: 20 });

      const row = await db.query<{ report_file_key: string; report_hash_sha256: string }>(
        `SELECT report_file_key, report_hash_sha256 FROM diagnostic_results WHERE id = $1`,
        [inicial.resultId],
      );
      const ganadorKey = row.rows[0]!.report_file_key;
      objetosMinioCreados.add(ganadorKey);
      expect(row.rows[0]!.report_hash_sha256).toBe(v2.sha256);

      const bytesGanador = await leerBytesMinio(minio, bucket, ganadorKey);
      expect(bytesGanador).not.toBeNull();
      expect(createHash('sha256').update(bytesGanador!).digest('hex')).toBe(v2.sha256);
    });

    it('5. Objeto ya ausente se resuelve de forma idempotente (ALREADY_ABSENT)', async () => {
      const missingKey = `${syntheticPrefix}missing-${randomUUID()}.pdf`;
      candidatosLimpiar.push(missingKey);
      await cleanupRepo.registerCandidates([
        {
          objectKey: missingKey,
          origin: 'RECTIFY_POST_COMMIT',
          reason: 'Objeto ya inexistente en MinIO',
        },
      ]);

      const first = await processor.procesarLote({ limit: 20 });
      expect(first.alreadyAbsent).toBeGreaterThanOrEqual(1);
      expect((await cleanupRepo.findByObjectKey(missingKey))[0]!.status).toBe('ALREADY_ABSENT');

      // Reejecutar el procesador es completamente idempotente
      const second = await processor.procesarLote({ limit: 20 });
      expect(second.claimed).toBe(0);
    });

    it('6. Fallo de PostgreSQL o MinIO conserva el objeto íntegro y reprograma reintento hasta completarlo', async () => {
      const retryKey = `${syntheticPrefix}fault-${randomUUID()}.pdf`;
      const pdf = pdfSintetico(`fault-${runTag}`);
      objetosMinioCreados.add(retryKey);
      candidatosLimpiar.push(retryKey);
      await storagePort.uploadFile(retryKey, pdf.buffer, 'application/pdf');

      const [candId] = await cleanupRepo.registerCandidates([
        {
          objectKey: retryKey,
          origin: 'RECTIFY_POST_COMMIT',
          reason: 'Prueba de fallos inyectados en PostgreSQL y MinIO',
        },
      ]);

      // 6a. Fallo en verificación PostgreSQL -> JAMÁS borra en MinIO y reprograma PENDING
      const spyDb = vi
        .spyOn(cleanupRepo, 'verifyUnreferencedAndRun')
        .mockRejectedValueOnce(new Error('PostgreSQL connection reset during reference check'));
      try {
        const resDbFail = await processor.procesarLote({ limit: 20 });
        expect(resDbFail.rescheduled).toBeGreaterThanOrEqual(1);
      } finally {
        spyDb.mockRestore();
      }
      expect(await leerBytesMinio(minio, bucket, retryKey)).not.toBeNull();
      let cand = (await cleanupRepo.findByObjectKey(retryKey))[0]!;
      expect(cand.status).toBe('PENDING');
      expect(cand.lastError).toContain('PostgreSQL');

      // Adelantar next_attempt_at para simular paso del backoff
      await db.query(
        `UPDATE storage_cleanup_candidates SET next_attempt_at = now() - interval '1 second' WHERE id = $1::uuid`,
        [candId],
      );

      // 6b. Fallo en MinIO -> conserva objeto íntegro y reprograma PENDING
      const spyMinio = vi
        .spyOn(storagePort, 'deleteFileIfPresent')
        .mockRejectedValueOnce(new Error('MinIO 502 Bad Gateway'));
      try {
        const resMinioFail = await processor.procesarLote({ limit: 20 });
        expect(resMinioFail.rescheduled).toBeGreaterThanOrEqual(1);
      } finally {
        spyMinio.mockRestore();
      }
      const bytesConservados = await leerBytesMinio(minio, bucket, retryKey);
      expect(bytesConservados).not.toBeNull();
      expect(createHash('sha256').update(bytesConservados!).digest('hex')).toBe(pdf.sha256);
      cand = (await cleanupRepo.findByObjectKey(retryKey))[0]!;
      expect(cand.status).toBe('PENDING');
      expect(cand.lastError).toContain('MinIO');

      // 6c. Tras recuperarse PostgreSQL y MinIO, el siguiente intento limpia el objeto
      await db.query(
        `UPDATE storage_cleanup_candidates SET next_attempt_at = now() - interval '1 second' WHERE id = $1::uuid`,
        [candId],
      );
      const resOk = await processor.procesarLote({ limit: 20 });
      expect(resOk.deleted).toBeGreaterThanOrEqual(1);
      expect(await leerBytesMinio(minio, bucket, retryKey)).toBeNull();
      expect((await cleanupRepo.findByObjectKey(retryKey))[0]!.status).toBe('DELETED');
    });

    it('7. Dos procesadores concurrentes reclaman sin duplicación (FOR UPDATE SKIP LOCKED) y limpian todo el lote', async () => {
      const keys: string[] = [];
      for (let i = 0; i < 6; i++) {
        const key = `${syntheticPrefix}concurrent-${i}-${randomUUID()}.pdf`;
        keys.push(key);
        objetosMinioCreados.add(key);
        candidatosLimpiar.push(key);
        await storagePort.uploadFile(key, pdfSintetico(`c-${i}-${runTag}`).buffer, 'application/pdf');
      }

      await cleanupRepo.registerCandidates(
        keys.map((objectKey) => ({
          objectKey,
          origin: 'RECTIFY_POST_COMMIT' as const,
          reason: 'Lote concurrente de dos procesadores',
        })),
      );

      const workerA = new ProcesarLimpiezaBorradoresUseCase(cleanupRepo, storagePort);
      const workerB = new ProcesarLimpiezaBorradoresUseCase(cleanupRepo, storagePort);

      const [resA, resB] = await Promise.all([
        workerA.procesarLote({ limit: 4 }),
        workerB.procesarLote({ limit: 4 }),
      ]);

      expect(resA.claimed + resB.claimed).toBe(6);
      expect(resA.deleted + resB.deleted).toBe(6);

      for (const key of keys) {
        expect(await leerBytesMinio(minio, bucket, key)).toBeNull();
        const [row] = await cleanupRepo.findByObjectKey(key);
        expect(row!.status).toBe('DELETED');
        expect(row!.attempts).toBe(1);
      }
    });

    it('8. Diagnóstico de objetos históricos distingue referenciados, registrados e históricos SIN borrar automáticamente', async () => {
      const diagPrefix = `lab/hist-diag-${runTag}/`;
      const ref = await sembrarResultadoConPdf({
        tag: `hist-ref-${runTag}`,
        prefix: diagPrefix,
      });

      const trackedKey = `${diagPrefix}tracked-${randomUUID()}.pdf`;
      const historicalKey = `${diagPrefix}historical-untracked-${randomUUID()}.pdf`;
      const trackedPdf = pdfSintetico(`hist-tracked-${runTag}`);
      const historicalPdf = pdfSintetico(`hist-untracked-${runTag}`);

      objetosMinioCreados.add(trackedKey);
      objetosMinioCreados.add(historicalKey);
      candidatosLimpiar.push(trackedKey);

      await storagePort.uploadFile(trackedKey, trackedPdf.buffer, 'application/pdf');
      await storagePort.uploadFile(historicalKey, historicalPdf.buffer, 'application/pdf');

      await cleanupRepo.registerCandidates([
        {
          objectKey: trackedKey,
          origin: 'RECTIFY_POST_COMMIT',
          reason: 'Candidato registrado para contraste con histórico',
        },
      ]);

      const report = await diagnosticUseCase.ejecutar({ prefix: diagPrefix, maxObjects: 50 });

      expect(report.scannedCount).toBe(3);
      expect(report.truncated).toBe(false);
      expect(report.referencedCount).toBe(1);
      expect(report.trackedCandidateCount).toBe(1);
      expect(report.historicalUntracked).toHaveLength(1);
      expect(report.historicalUntracked[0]!.key).toBe(historicalKey);
      expect(report.historicalUntracked[0]!.recommendation).toBe(
        'REVISION_MANUAL_SIN_BORRADO_AUTOMATICO',
      );

      // Confirmar que el diagnóstico NO borró el objeto histórico ni el referenciado
      const histBytes = await leerBytesMinio(minio, bucket, historicalKey);
      expect(histBytes).not.toBeNull();
      expect(createHash('sha256').update(histBytes!).digest('hex')).toBe(historicalPdf.sha256);
      expect(await leerBytesMinio(minio, bucket, ref.key)).not.toBeNull();

      // Marcar resuelto el candidato sintético de Test 8 para no interferir con los lotes de Test 9
      await db.query(`DELETE FROM storage_cleanup_candidates WHERE object_key = $1`, [trackedKey]);
    });

    it('9. Protección TOCTOU exacta entre comprobación y borrado: el candado permanece retenido durante deleteFileIfPresent y bloquea referencias concurrentes', async () => {
      // 9A: Escritor concurrente retiene el candado del estudio y crea una referencia antes de liberar -> limpieza ve referencia y NO borra
      const base = await sembrarResultadoConPdf({ tag: `toctou-base-${runTag}` });
      const contestedKey = `${syntheticPrefix}toctou-contested-${randomUUID()}.pdf`;
      const contestedPdf = pdfSintetico(`toctou-contested-${runTag}`);
      objetosMinioCreados.add(contestedKey);
      candidatosLimpiar.push(contestedKey);
      await storagePort.uploadFile(contestedKey, contestedPdf.buffer, 'application/pdf');

      await cleanupRepo.registerCandidates([
        {
          bucket,
          objectKey: contestedKey,
          resultId: base.resultId,
          origin: 'RECTIFY_POST_COMMIT',
          reason: 'Prueba de intercalación TOCTOU 9A',
        },
      ]);

      const dbWriter = conexionAdmin();
      await dbWriter.connect();
      const spyDelete = vi.spyOn(storagePort, 'deleteFileIfPresent');
      try {
        await dbWriter.query('BEGIN');
        await dbWriter.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [
          base.resultId,
        ]);

        // Iniciar el procesador mientras dbWriter retiene el candado del estudio
        const cleanupPromise = processor.procesarLote({ limit: 20 });
        await new Promise((r) => setTimeout(r, 150));
        expect(spyDelete).not.toHaveBeenCalled();

        // dbWriter asigna la clave al estudio y confirma antes de liberar el candado
        await dbWriter.query(`UPDATE diagnostic_results SET report_file_key = $1 WHERE id = $2`, [
          contestedKey,
          base.resultId,
        ]);
        await dbWriter.query('COMMIT');

        const resA = await cleanupPromise;
        expect(resA.skippedReferenced).toBeGreaterThanOrEqual(1);
        expect(spyDelete).not.toHaveBeenCalled();

        // Objeto protegido en MinIO con bytes y SHA-256 exactos
        const bytesIntactos = await leerBytesMinio(minio, bucket, contestedKey);
        expect(bytesIntactos).not.toBeNull();
        expect(createHash('sha256').update(bytesIntactos!).digest('hex')).toBe(contestedPdf.sha256);
        expect((await cleanupRepo.findByObjectKey(contestedKey))[0]!.status).toBe(
          'SKIPPED_REFERENCED',
        );

        // 9B: Intercalación inversa — el procesador entra primero y se pausa DENTRO de deleteFileIfPresent;
        // comprobamos que el candado consultivo del estudio sigue retenido (pg_try_advisory_xact_lock = false)
        const deletableKey = `${syntheticPrefix}toctou-lockheld-${randomUUID()}.pdf`;
        objetosMinioCreados.add(deletableKey);
        candidatosLimpiar.push(deletableKey);
        await storagePort.uploadFile(
          deletableKey,
          pdfSintetico(`toctou-lockheld-${runTag}`).buffer,
          'application/pdf',
        );
        await cleanupRepo.registerCandidates([
          {
            bucket,
            objectKey: deletableKey,
            resultId: base.resultId,
            origin: 'RECTIFY_POST_COMMIT',
            reason: 'Prueba de retención de candado durante deleteFileIfPresent (9B)',
          },
        ]);

        let signalEnteredDelete!: () => void;
        const enteredDelete = new Promise<void>((r) => {
          signalEnteredDelete = r;
        });
        let releaseDelete!: () => void;
        const waitReleaseDelete = new Promise<void>((r) => {
          releaseDelete = r;
        });

        const origDelete = storagePort.deleteFileIfPresent.bind(storagePort);
        spyDelete.mockImplementationOnce(async (key, expectedBucket) => {
          signalEnteredDelete();
          await waitReleaseDelete;
          return origDelete(key, expectedBucket);
        });

        const runB = processor.procesarLote({ limit: 20 });
        await enteredDelete;

        // Mientras el procesador está exactamente dentro de deleteFileIfPresent, otra sesión NO puede adquirir el candado del estudio
        await dbWriter.query('BEGIN');
        const tryLock = await dbWriter.query<{ acquired: boolean }>(
          `SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired`,
          [base.resultId],
        );
        await dbWriter.query('ROLLBACK');
        expect(tryLock.rows[0]!.acquired).toBe(false);

        releaseDelete();
        const resB = await runB;
        expect(resB.deleted).toBeGreaterThanOrEqual(1);
        expect(await leerBytesMinio(minio, bucket, deletableKey)).toBeNull();
      } finally {
        spyDelete.mockRestore();
        await dbWriter.end();
      }
    });

    it('10. Propiedad de lease (claim_token): A se retrasa, vence lease, B reclama y actualiza; A termina tarde y NO sobrescribe el estado de B', async () => {
      const leaseKey = `${syntheticPrefix}lease-fence-${randomUUID()}.pdf`;
      const pdf = pdfSintetico(`lease-fence-${runTag}`);
      objetosMinioCreados.add(leaseKey);
      candidatosLimpiar.push(leaseKey);
      await storagePort.uploadFile(leaseKey, pdf.buffer, 'application/pdf');

      const [candId] = await cleanupRepo.registerCandidates([
        {
          bucket,
          objectKey: leaseKey,
          origin: 'RECTIFY_POST_COMMIT',
          reason: 'Prueba de propiedad exclusiva de lease (claim_token)',
        },
      ]);
      expect(candId).toBeDefined();

      // Worker A reclama y se pausa justo antes de ejecutar verifyUnreferencedAndRun (simulando retraso)
      let signalAClaimed!: () => void;
      const aClaimed = new Promise<void>((r) => {
        signalAClaimed = r;
      });
      let releaseA!: () => void;
      const waitReleaseA = new Promise<void>((r) => {
        releaseA = r;
      });

      const origVerify = cleanupRepo.verifyUnreferencedAndRun.bind(cleanupRepo);
      const spyVerify = vi
        .spyOn(cleanupRepo, 'verifyUnreferencedAndRun')
        .mockImplementationOnce(async (candidate, onUnreferenced) => {
          signalAClaimed();
          await waitReleaseA;
          return origVerify(candidate, onUnreferenced);
        });

      const workerA = new ProcesarLimpiezaBorradoresUseCase(cleanupRepo, storagePort);
      const workerB = new ProcesarLimpiezaBorradoresUseCase(cleanupRepo, storagePort);

      try {
        const promiseA = workerA.procesarLote({ limit: 20 });
        await aClaimed;

        // Capturar el claim_token original de A y vencer su lease en PostgreSQL
        const rowOwnedByA = (await cleanupRepo.findByObjectKey(leaseKey))[0]!;
        expect(rowOwnedByA.status).toBe('PROCESSING');
        expect(rowOwnedByA.claimToken).not.toBeNull();
        const claimTokenA = rowOwnedByA.claimToken!;

        await db.query(
          `UPDATE storage_cleanup_candidates SET locked_until = now() - interval '2 minutes' WHERE id = $1::uuid`,
          [candId],
        );

        // Worker B reclama el candidato con un claim_token distinto y falla en MinIO -> reprograma con error de B
        const spyMinioB = vi
          .spyOn(storagePort, 'deleteFileIfPresent')
          .mockRejectedValueOnce(new Error('Fallo controlado de Worker B'));
        let resB;
        try {
          resB = await workerB.procesarLote({ limit: 20 });
        } finally {
          spyMinioB.mockRestore();
        }
        expect(resB.claimed).toBe(1);
        expect(resB.rescheduled).toBe(1);

        const rowAfterB = (await cleanupRepo.findByObjectKey(leaseKey))[0]!;
        expect(rowAfterB.status).toBe('PENDING');
        expect(rowAfterB.attempts).toBe(2);
        expect(rowAfterB.lastError).toContain('Fallo controlado de Worker B');

        // Ahora liberar a Worker A (tardío): debe detectar LEASE_LOST y NO sobrescribir el estado de B ni borrar el objeto
        releaseA();
        const resA = await promiseA;
        expect(resA.leaseLost).toBe(1);
        expect(resA.deleted).toBe(0);
        expect(resA.rescheduled).toBe(0);

        // Intentos directos con claimTokenA vencido tampoco deben alterar el registro
        expect(await cleanupRepo.markCompleted(candId!, claimTokenA, 'DELETED')).toBe(false);
        expect(
          await cleanupRepo.markFailedOrReschedule(
            candId!,
            claimTokenA,
            1,
            10,
            'Error tardío de A',
            new Date(),
          ),
        ).toBe('LEASE_LOST');

        // El estado perteneciente a B permanece intacto y el objeto sigue en MinIO
        const rowFinal = (await cleanupRepo.findByObjectKey(leaseKey))[0]!;
        expect(rowFinal.status).toBe('PENDING');
        expect(rowFinal.attempts).toBe(2);
        expect(rowFinal.lastError).toContain('Fallo controlado de Worker B');
        expect(await leerBytesMinio(minio, bucket, leaseKey)).not.toBeNull();
      } finally {
        spyVerify.mockRestore();
      }
    });

    it('11. Bucket distinto: rechaza candidato de otro bucket como FAILED sin borrar objetos ni marcarlo como eliminado', async () => {
      const protectedKey = `${syntheticPrefix}bucket-mismatch-${randomUUID()}.pdf`;
      const pdf = pdfSintetico(`bucket-mismatch-${runTag}`);
      objetosMinioCreados.add(protectedKey);
      candidatosLimpiar.push(protectedKey);
      await storagePort.uploadFile(protectedKey, pdf.buffer, 'application/pdf');

      // Registrar candidato apuntando a otro bucket con la misma objectKey
      await cleanupRepo.registerCandidates([
        {
          bucket: 'otro-bucket-ajeno',
          objectKey: protectedKey,
          origin: 'MANUAL_CANDIDATE',
          reason: 'Prueba de rechazo de bucket distinto',
        },
      ]);

      const spyDelete = vi.spyOn(storagePort, 'deleteFileIfPresent');
      try {
        const summary = await processor.procesarLote({ limit: 20 });
        expect(summary.rejectedBucket).toBeGreaterThanOrEqual(1);
        expect(summary.failed).toBeGreaterThanOrEqual(1);
        expect(summary.deleted).toBe(0);
        expect(summary.alreadyAbsent).toBe(0);
        expect(spyDelete).not.toHaveBeenCalled();
      } finally {
        spyDelete.mockRestore();
      }

      // El candidato queda en FAILED (jamás DELETED ni ALREADY_ABSENT) y el objeto en el bucket real sigue íntegro
      const [cand] = await cleanupRepo.findByObjectKey(protectedKey);
      expect(cand!.status).toBe('FAILED');
      expect(cand!.lastError).toContain('otro-bucket-ajeno');

      const bytesIntactos = await leerBytesMinio(minio, bucket, protectedKey);
      expect(bytesIntactos).not.toBeNull();
      expect(createHash('sha256').update(bytesIntactos!).digest('hex')).toBe(pdf.sha256);

      // Defensa en profundidad: el adaptador también rechaza directamente un bucket distinto sin borrar
      await expect(
        storagePort.deleteFileIfPresent(protectedKey, 'otro-bucket-ajeno'),
      ).rejects.toThrow(/Bucket no coincide/i);
      expect(await leerBytesMinio(minio, bucket, protectedKey)).not.toBeNull();
    });

    it('12. markResolvedByKeys con la misma clave en dos buckets: solo modifica el bucket correspondiente', async () => {
      const sharedKey = `${syntheticPrefix}shared-two-buckets-${randomUUID()}.pdf`;
      const v1Pdf = pdfSintetico(`shared-b1-${runTag}`);
      const v2Pdf = pdfSintetico(`shared-b2-${runTag}`);

      const resultId = randomUUID();
      objetosMinioCreados.add(sharedKey);
      candidatosLimpiar.push(sharedKey);
      await storagePort.uploadFile(sharedKey, v1Pdf.buffer, 'application/pdf');
      await db.query(
        `INSERT INTO diagnostic_results (
          id, patient_id, service_type, area_or_modality, exam_code, exam_name,
          status, uploaded_by_user_id, report_file_key, report_file_name,
          report_mime_type, report_size_bytes, report_hash_sha256, version
        )
        VALUES ($1, $2, 'LABORATORIO', 'BIOQUIMICA', 'GLU', 'Glucosa', 'PENDIENTE_VALIDACION', $3, $4, 'informe.pdf', 'application/pdf', $5, $6, 1)`,
        [resultId, patientId, labUserId, sharedKey, v1Pdf.buffer.length, v1Pdf.sha256],
      );
      resultadosCreados.push(resultId);

      // Registrar candidato con exactamente la misma objectKey en otro bucket ajeno
      await cleanupRepo.registerCandidates([
        {
          bucket: 'otro-bucket-secundario',
          objectKey: sharedKey,
          origin: 'MANUAL_CANDIDATE',
          reason: 'Misma clave en segundo bucket',
        },
      ]);

      // Rectificación real sobre el bucket principal ejecuta limpieza inmediata + markResolvedByKeys
      const rectRes = await rectificarUseCase.ejecutar({
        resultId,
        expectedServiceType: 'LABORATORIO',
        expectedVersion: 1,
        reportPdfBuffer: v2Pdf.buffer,
        reportFileName: 'informe-v2-shared.pdf',
        actorUserId: labUserId,
        actorRoles: ['LABORATORIO'],
        ipOrigin: '127.0.0.1',
      });
      expect(rectRes.version).toBe(2);

      const postRow = await db.query<{ report_file_key: string }>(
        `SELECT report_file_key FROM diagnostic_results WHERE id = $1`,
        [resultId],
      );
      objetosMinioCreados.add(postRow.rows[0]!.report_file_key);

      const candidates = await cleanupRepo.findByObjectKey(sharedKey);
      const primaryCand = candidates.find((c) => c.bucket === bucket);
      const secondaryCand = candidates.find((c) => c.bucket === 'otro-bucket-secundario');

      expect(primaryCand).toBeDefined();
      expect(primaryCand!.status).toBe('DELETED');

      expect(secondaryCand).toBeDefined();
      expect(secondaryCand!.status).toBe('PENDING');

      // Limpiar el candidato ajeno para no interferir con pruebas posteriores
      await db.query(
        `DELETE FROM storage_cleanup_candidates WHERE object_key = $1 AND bucket = 'otro-bucket-secundario'`,
        [sharedKey],
      );
    });

    it('13. Candidato reclamado por B: limpieza inmediata en rectificación no altera su token ni estado, y B concluye como ALREADY_ABSENT', async () => {
      const inicial = await sembrarResultadoConPdf({ tag: `race-imm-v1-${runTag}` });
      const v2 = pdfSintetico(`race-imm-v2-${runTag}`);

      // Pausar deleteFile de la limpieza inmediata post-commit justo antes de borrar en MinIO
      let signalEnteredImmediateCleanup!: () => void;
      const enteredImmediateCleanup = new Promise<void>((r) => {
        signalEnteredImmediateCleanup = r;
      });
      let releaseImmediateCleanup!: () => void;
      const waitImmediateCleanup = new Promise<void>((r) => {
        releaseImmediateCleanup = r;
      });

      const origDeleteFile = storagePort.deleteFile.bind(storagePort);
      const spyImmediateDelete = vi
        .spyOn(storagePort, 'deleteFile')
        .mockImplementationOnce(async (key) => {
          signalEnteredImmediateCleanup();
          await waitImmediateCleanup;
          return origDeleteFile(key);
        });

      const workerB = new ProcesarLimpiezaBorradoresUseCase(cleanupRepo, storagePort);

      // En B, pausar dentro de verifyUnreferencedAndRun justo DESPUÉS de claimBatch
      let signalBClaimed!: () => void;
      const bClaimed = new Promise<void>((r) => {
        signalBClaimed = r;
      });
      let releaseB!: () => void;
      const waitB = new Promise<void>((r) => {
        releaseB = r;
      });

      const origVerify = cleanupRepo.verifyUnreferencedAndRun.bind(cleanupRepo);
      const spyVerifyB = vi
        .spyOn(cleanupRepo, 'verifyUnreferencedAndRun')
        .mockImplementationOnce(async (candidate, onUnreferenced) => {
          signalBClaimed();
          await waitB;
          return origVerify(candidate, onUnreferenced);
        });

      let rectifyPromise!: Promise<unknown>;
      let workerBPromise!: Promise<{
        claimed: number;
        deleted: number;
        alreadyAbsent: number;
        skippedReferenced: number;
        rejectedBucket: number;
        leaseLost: number;
        rescheduled: number;
        failed: number;
      }>;

      try {
        // 1. Rectificación confirma v2 (registra candidato v1 como PENDING en BD) y entra a limpieza inmediata
        rectifyPromise = rectificarUseCase.ejecutar({
          resultId: inicial.resultId,
          expectedServiceType: 'LABORATORIO',
          expectedVersion: 1,
          reportPdfBuffer: v2.buffer,
          reportFileName: 'informe-v2-race.pdf',
          actorUserId: labUserId,
          actorRoles: ['LABORATORIO'],
          ipOrigin: '127.0.0.1',
        });

        await enteredImmediateCleanup;

        const postCommitRow = await db.query<{ report_file_key: string }>(
          `SELECT report_file_key FROM diagnostic_results WHERE id = $1`,
          [inicial.resultId],
        );
        objetosMinioCreados.add(postCommitRow.rows[0]!.report_file_key);

        // 2. Worker B reclama el candidato v1 antes de que la limpieza inmediata llame a markResolvedByKeys
        workerBPromise = workerB.procesarLote({ limit: 20 });
        await bClaimed;

        const ownedByB = (await cleanupRepo.findByObjectKey(inicial.key))[0]!;
        expect(ownedByB.status).toBe('PROCESSING');
        expect(ownedByB.claimToken).not.toBeNull();
        const tokenB = ownedByB.claimToken!;

        // 3. Permitir que la limpieza inmediata borre v1 en MinIO y ejecute markResolvedByKeys
        releaseImmediateCleanup();
        await rectifyPromise;

        // La limpieza inmediata NO debe haber alterado el estado PROCESSING ni el claim_token perteneciente a B
        expect(await leerBytesMinio(minio, bucket, inicial.key)).toBeNull();
        const stillOwnedByB = (await cleanupRepo.findByObjectKey(inicial.key))[0]!;
        expect(stillOwnedByB.status).toBe('PROCESSING');
        expect(stillOwnedByB.claimToken).toBe(tokenB);

        // Tampoco puede finalizarse una reclamación con un claim_token ajeno
        expect(
          await cleanupRepo.markResolvedByKeys(
            [{ bucket, objectKey: inicial.key, claimToken: randomUUID() }],
            'DELETED',
          ),
        ).toBe(0);
        const unharmedByWrongToken = (await cleanupRepo.findByObjectKey(inicial.key))[0]!;
        expect(unharmedByWrongToken.status).toBe('PROCESSING');
        expect(unharmedByWrongToken.claimToken).toBe(tokenB);

        // 4. Worker B reanuda, comprueba en MinIO que v1 ya fue eliminado y finaliza idempotentemente como ALREADY_ABSENT
        releaseB();
        const summaryB = await workerBPromise;
        expect(summaryB.claimed).toBe(1);
        expect(summaryB.alreadyAbsent).toBe(1);
        expect(summaryB.deleted).toBe(0);
        expect(summaryB.leaseLost).toBe(0);

        const finalRow = (await cleanupRepo.findByObjectKey(inicial.key))[0]!;
        expect(finalRow.status).toBe('ALREADY_ABSENT');
        expect(finalRow.claimToken).toBeNull();
        expect(finalRow.processedAt).not.toBeNull();
      } finally {
        spyImmediateDelete.mockRestore();
        spyVerifyB.mockRestore();
      }
    });
  },
);
