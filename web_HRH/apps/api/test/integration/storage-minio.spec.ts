import { createHash, randomBytes } from 'node:crypto';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Client } from 'minio';
import { MINIO } from '../../src/shared/storage/minio.module';
import { EVIDENCE_STORAGE } from '../../src/modules/identity/application/ports/tokens';
import type { MinioStorageAdapter } from '../../src/modules/diagnostics/infrastructure/storage/minio-storage.adapter';
import type { EvidenceStorage } from '../../src/modules/identity/application/ports/evidence-storage.port';
import { crearAppDePrueba, integracionActiva } from './helpers/app';

async function httpGet(urlStr: string): Promise<{ statusCode: number; data: Buffer }> {
  const res = await fetch(urlStr);
  const arrayBuffer = await res.arrayBuffer();
  return {
    statusCode: res.status,
    data: Buffer.from(arrayBuffer),
  };
}

describe.skipIf(!integracionActiva)('Integración: Almacenamiento MinIO (Item 5)', () => {
  let app: NestFastifyApplication;
  let minioClient: Client;
  let diagnosticsStorage: MinioStorageAdapter;
  let evidenceStorage: EvidenceStorage;

  const BUCKET_DIAGNOSTICS = 'hospital-diagnostics';
  const BUCKET_EVIDENCE = 'hhrh-evidence';

  // Registro y seguimiento de objetos creados por la suite
  const objetosCreados: Array<{ bucket: string; key: string }> = [];

  function registrarObjeto(bucket: string, key: string): void {
    objetosCreados.push({ bucket, key });
  }

  async function limpiarObjetos(): Promise<void> {
    while (objetosCreados.length > 0) {
      const item = objetosCreados.pop();
      if (!item) break;
      try {
        await minioClient.removeObject(item.bucket, item.key);
      } catch (e) {
        console.warn(
          `[cleanup-warning] No se pudo limpiar objeto MinIO ${item.bucket}/${item.key}: ${(e as Error).message}`,
        );
      }
    }
  }

  beforeAll(async () => {
    app = await crearAppDePrueba();
    minioClient = app.get<Client>(MINIO);
    diagnosticsStorage = app.get<MinioStorageAdapter>('StoragePort');
    evidenceStorage = app.get<EvidenceStorage>(EVIDENCE_STORAGE);
  });

  afterEach(async () => {
    // Garantiza limpieza automática después de cada prueba individual
    await limpiarObjetos();
  });

  afterAll(async () => {
    await limpiarObjetos();
    await app.close();
  });

  it('prepara y verifica la existencia de los buckets hospital-diagnostics y hhrh-evidence', async () => {
    await diagnosticsStorage.ensureBucket();
    await evidenceStorage.ensureBucket();

    const diagExists = await minioClient.bucketExists(BUCKET_DIAGNOSTICS);
    const evidExists = await minioClient.bucketExists(BUCKET_EVIDENCE);

    expect(diagExists).toBe(true);
    expect(evidExists).toBe(true);
  });

  it('sube un archivo de prueba genérico (no sensible), verifica integridad SHA-256 al descargar y realiza limpieza', async () => {
    const testKey = `test-artifacts/asset-${Date.now()}.bin`;
    // Registro preventivo del objeto antes de la subida
    registrarObjeto(BUCKET_DIAGNOSTICS, testKey);

    // Contenido binario sintético sin PII
    const rawContent = Buffer.from(
      `Hospital Regional de Ayacucho - Test Asset Integracion MinIO: ${randomBytes(64).toString('hex')}`,
      'utf-8',
    );
    const expectedHash = createHash('sha256').update(rawContent).digest('hex');

    // 1. Subir vía StoragePort (MinioStorageAdapter)
    await diagnosticsStorage.uploadFile(testKey, rawContent, 'application/octet-stream');

    // 2. Descargar directamente desde MinIO y comprobar integridad SHA-256
    const dataStream = await minioClient.getObject(BUCKET_DIAGNOSTICS, testKey);
    const chunks: Buffer[] = [];
    for await (const chunk of dataStream) {
      chunks.push(chunk as Buffer);
    }
    const downloadedBuffer = Buffer.concat(chunks);
    const downloadedHash = createHash('sha256').update(downloadedBuffer).digest('hex');

    expect(downloadedBuffer.equals(rawContent)).toBe(true);
    expect(downloadedHash).toBe(expectedHash);

    // 3. Generar URL prefirmada y verificar TTL <= 900s
    const presignedUrl = await diagnosticsStorage.generatePresignedDownloadUrl(testKey, 900);
    expect(presignedUrl).toBeDefined();
    expect(presignedUrl).toContain('X-Amz-Signature');
    expect(presignedUrl).toContain('X-Amz-Expires=900');

    // 4. Descarga exitosa mediante la URL prefirmada
    const presignedRes = await httpGet(presignedUrl);
    expect(presignedRes.statusCode).toBe(200);
    const presignedHash = createHash('sha256').update(presignedRes.data).digest('hex');
    expect(presignedHash).toBe(expectedHash);

    // 5. Denegación de acceso no autorizado (acceso directo sin firma o con firma manipulada)
    const urlSinFirma = presignedUrl.split('?')[0];
    if (urlSinFirma) {
      const deniedRes = await httpGet(urlSinFirma);
      expect(deniedRes.statusCode).toBe(403);
    }

    const urlFirmaAdulterada = presignedUrl.replace(/X-Amz-Signature=[a-f0-9]+/, 'X-Amz-Signature=badsignature0000');
    const deniedTampered = await httpGet(urlFirmaAdulterada);
    expect(deniedTampered.statusCode).toBe(403);

    // 6. Limpieza garantizada del objeto de prueba
    await minioClient.removeObject(BUCKET_DIAGNOSTICS, testKey);

    // Verificar que el objeto ya no existe
    await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, testKey)).rejects.toThrow();
  });

  it('verifica generación de URL prefirmada de subida y consulta en MinioEvidenceAdapter', async () => {
    const evidenceKey = `test-evidence/evidence-${Date.now()}.pdf`;

    const putUrl = await evidenceStorage.presignPut({
      objectKey: evidenceKey,
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      expiresInSeconds: 900,
    });
    expect(putUrl).toContain('X-Amz-Expires=900');
    expect(putUrl).toContain('X-Amz-Signature');

    const getUrl = await evidenceStorage.presignGet({
      objectKey: evidenceKey,
      expiresInSeconds: 600,
    });
    expect(getUrl).toContain('X-Amz-Expires=600');
    expect(getUrl).toContain('X-Amz-Signature');

    // statObject devuelve null para objeto inexistente
    const stat = await evidenceStorage.statObject(evidenceKey);
    expect(stat).toBeNull();
  });

  it('garantiza la limpieza del objeto MinIO incluso si ocurre un fallo o aserción fallida durante la prueba (ruta de fallo)', async () => {
    const failureKey = `test-artifacts/controlled-failure-${Date.now()}.bin`;
    // Registro preventivo del objeto antes de que se cree en MinIO
    registrarObjeto(BUCKET_DIAGNOSTICS, failureKey);

    const dummyContent = Buffer.from('Contenido de prueba para verificación de fallo', 'utf-8');
    await diagnosticsStorage.uploadFile(failureKey, dummyContent, 'application/octet-stream');

    // Confirmar que el objeto fue subido y existe en MinIO
    const statInicial = await minioClient.statObject(BUCKET_DIAGNOSTICS, failureKey);
    expect(statInicial.size).toBe(dummyContent.length);

    // Simular un bloque de prueba donde ocurre un error o aserción fallida
    let errorCapturado: Error | null = null;
    try {
      await (async () => {
        // Aserción que falla deliberadamente en la prueba
        expect('valor_esperado').toBe('valor_que_no_coincide');
      })();
    } catch (err) {
      errorCapturado = err as Error;
    } finally {
      // El hook de limpieza o bloque finally asegura la eliminación del recurso
      await limpiarObjetos();
    }

    // Verificar que el error original fue capturado y no silenciado
    expect(errorCapturado).not.toBeNull();
    expect(errorCapturado?.message).toContain('valor_que_no_coincide');

    // Verificar que a pesar del error en la prueba, el objeto fue efectivamente eliminado de MinIO
    await expect(minioClient.statObject(BUCKET_DIAGNOSTICS, failureKey)).rejects.toThrow();
  });
});
