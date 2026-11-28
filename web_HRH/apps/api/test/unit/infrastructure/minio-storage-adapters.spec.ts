import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from 'minio';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../../src/shared/config/env.schema';
import { MinioStorageAdapter } from '../../../src/modules/diagnostics/infrastructure/storage/minio-storage.adapter';
import { MinioEvidenceAdapter } from '../../../src/modules/identity/infrastructure/storage/minio-evidence.adapter';

describe('MinIO Storage Adapters (Diagnósticos y Evidencias)', () => {
  let mockMinioClient: Partial<Client>;
  let mockConfigDiagnostics: Partial<ConfigService<Env, true>>;
  let mockConfigEvidence: Partial<ConfigService<Env, true>>;

  beforeEach(() => {
    mockMinioClient = {
      bucketExists: vi.fn().mockResolvedValue(true),
      makeBucket: vi.fn().mockResolvedValue(undefined),
      putObject: vi.fn().mockResolvedValue({ etag: 'etag-123' }),
      presignedGetObject: vi.fn().mockResolvedValue('https://minio.hospital.pe/download?signed=1'),
      presignedPutObject: vi.fn().mockResolvedValue('https://minio.hospital.pe/upload?signed=1'),
      statObject: vi.fn().mockResolvedValue({ size: 2048, etag: 'etag-456' }),
    };

    mockConfigDiagnostics = {
      get: vi.fn((key: string) => {
        if (key === 'MINIO_BUCKET_DIAGNOSTICS') return 'hospital-diagnostics';
        return undefined;
      }) as never,
    };

    mockConfigEvidence = {
      get: vi.fn((key: string) => {
        if (key === 'MINIO_BUCKET_EVIDENCE') return 'hospital-evidence';
        return undefined;
      }) as never,
    };
  });

  describe('MinioStorageAdapter (Diagnósticos)', () => {
    it('crea el bucket si no existe durante ensureBucket', async () => {
      mockMinioClient.bucketExists = vi.fn().mockResolvedValue(false);
      const adapter = new MinioStorageAdapter(
        mockMinioClient as Client,
        mockConfigDiagnostics as ConfigService<Env, true>,
      );

      await adapter.ensureBucket();

      expect(mockMinioClient.bucketExists).toHaveBeenCalledWith('hospital-diagnostics');
      expect(mockMinioClient.makeBucket).toHaveBeenCalledWith('hospital-diagnostics');
    });

    it('sube un archivo con clave, buffer y content-type especificado', async () => {
      const adapter = new MinioStorageAdapter(
        mockMinioClient as Client,
        mockConfigDiagnostics as ConfigService<Env, true>,
      );
      const buffer = Buffer.from('PDF_CONTENT_TEST');

      await adapter.uploadFile('lab/res-1.pdf', buffer, 'application/pdf');

      expect(mockMinioClient.putObject).toHaveBeenCalledWith(
        'hospital-diagnostics',
        'lab/res-1.pdf',
        buffer,
        buffer.length,
        { 'Content-Type': 'application/pdf' },
      );
    });

    it('genera URL prefirmada de descarga limitando el TTL a un máximo estricto de 900 segundos', async () => {
      const adapter = new MinioStorageAdapter(
        mockMinioClient as Client,
        mockConfigDiagnostics as ConfigService<Env, true>,
      );

      // Petición con 3600 segundos (1 hora) -> debe recortarse a 900s
      const url = await adapter.generatePresignedDownloadUrl('lab/res-1.pdf', 3600);

      expect(url).toBe('https://minio.hospital.pe/download?signed=1');
      expect(mockMinioClient.presignedGetObject).toHaveBeenCalledWith(
        'hospital-diagnostics',
        'lab/res-1.pdf',
        900,
      );
    });
  });

  describe('MinioEvidenceAdapter (Evidencias de Representación)', () => {
    it('crea el bucket de evidencias si no existe', async () => {
      mockMinioClient.bucketExists = vi.fn().mockResolvedValue(false);
      const adapter = new MinioEvidenceAdapter(
        mockMinioClient as Client,
        mockConfigEvidence as ConfigService<Env, true>,
      );

      await adapter.ensureBucket();

      expect(mockMinioClient.bucketExists).toHaveBeenCalledWith('hospital-evidence');
      expect(mockMinioClient.makeBucket).toHaveBeenCalledWith('hospital-evidence');
    });

    it('genera URL prefirmada de subida (PUT) acotada a máximo 900 segundos', async () => {
      const adapter = new MinioEvidenceAdapter(
        mockMinioClient as Client,
        mockConfigEvidence as ConfigService<Env, true>,
      );

      const url = await adapter.presignPut({
        objectKey: 'evidence/doc-1.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        expiresInSeconds: 1800, // Debe acotarse a 900s
      });

      expect(url).toBe('https://minio.hospital.pe/upload?signed=1');
      expect(mockMinioClient.presignedPutObject).toHaveBeenCalledWith(
        'hospital-evidence',
        'evidence/doc-1.pdf',
        900,
      );
    });

    it('retorna metadatos de statObject o null si el objeto no existe en MinIO', async () => {
      const adapter = new MinioEvidenceAdapter(
        mockMinioClient as Client,
        mockConfigEvidence as ConfigService<Env, true>,
      );

      const statOk = await adapter.statObject('evidence/doc-1.pdf');
      expect(statOk).toEqual({ size: 2048, etag: 'etag-456' });

      mockMinioClient.statObject = vi.fn().mockRejectedValue(new Error('NotFound'));
      const statFail = await adapter.statObject('evidence/inexistente.pdf');
      expect(statFail).toBeNull();
    });
  });
});
