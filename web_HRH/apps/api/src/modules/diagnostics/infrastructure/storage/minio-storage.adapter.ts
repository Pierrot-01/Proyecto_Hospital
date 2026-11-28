import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { MINIO } from '../../../../shared/storage/minio.module';
import type { StoragePort, StoredObjectInfo } from '../../application/ports/storage.port';

@Injectable()
export class MinioStorageAdapter implements StoragePort {
  private readonly logger = new Logger(MinioStorageAdapter.name);
  private readonly bucket: string;

  constructor(
    @Inject(MINIO) private readonly client: Client,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {
    this.bucket =
      this.config.get('MINIO_BUCKET_DIAGNOSTICS', { infer: true }) || 'hospital-diagnostics';
  }

  getConfiguredBucket(): string {
    return this.bucket;
  }

  async ensureBucket(): Promise<void> {
    try {
      const existe = await this.client.bucketExists(this.bucket);
      if (!existe) {
        await this.client.makeBucket(this.bucket);
        this.logger.log(`Bucket de diagnósticos creado: ${this.bucket}`);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error al verificar/crear bucket MinIO (${this.bucket}): ${msg}`);
      throw new AppException(
        ERRORES.STORAGE_UNAVAILABLE,
        502,
        'El servicio de almacenamiento documental clínico no se encuentra disponible temporalmente.',
      );
    }
  }

  async uploadFile(key: string, buffer: Buffer, mimeType: string): Promise<void> {
    await this.ensureBucket();
    try {
      await this.client.putObject(this.bucket, key, buffer, buffer.length, {
        'Content-Type': mimeType,
      });
    } catch (error) {
      if (error instanceof AppException) throw error;
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error al cargar objeto MinIO (${key}): ${msg}`);
      throw new AppException(
        ERRORES.STORAGE_UNAVAILABLE,
        502,
        'No fue posible almacenar el archivo clínico en el repositorio documental.',
      );
    }
  }

  async deleteFile(key: string): Promise<void> {
    try {
      await this.client.removeObject(this.bucket, key);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error al eliminar objeto MinIO (${key}): ${msg}`);
      throw new AppException(
        ERRORES.STORAGE_UNAVAILABLE,
        502,
        'No fue posible limpiar el objeto en el repositorio documental.',
      );
    }
  }

  async deleteFileIfPresent(
    key: string,
    expectedBucket?: string,
  ): Promise<'DELETED' | 'ALREADY_ABSENT'> {
    if (expectedBucket && expectedBucket !== this.bucket) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        `Bucket no coincide: se recibió '${expectedBucket}' pero el adaptador opera sobre '${this.bucket}'.`,
      );
    }
    try {
      await this.client.statObject(this.bucket, key);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'NotFound' || code === 'NoSuchKey' || code === 'NoSuchBucket') {
        return 'ALREADY_ABSENT';
      }
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error al comprobar objeto MinIO (${key}) antes de limpiar: ${msg}`);
      throw new AppException(
        ERRORES.STORAGE_UNAVAILABLE,
        502,
        'No fue posible comprobar el objeto en el repositorio documental.',
      );
    }

    await this.deleteFile(key);
    return 'DELETED';
  }

  async listObjects(
    prefix: string,
    maxKeys: number,
  ): Promise<{ items: StoredObjectInfo[]; truncated: boolean }> {
    const limite = Math.max(1, Math.min(maxKeys, 5_000));
    try {
      const existe = await this.client.bucketExists(this.bucket);
      if (!existe) {
        return { items: [], truncated: false };
      }

      return await new Promise<{ items: StoredObjectInfo[]; truncated: boolean }>(
        (resolve, reject) => {
          const items: StoredObjectInfo[] = [];
          let truncated = false;
          const stream = this.client.listObjectsV2(this.bucket, prefix, true);

          stream.on('data', (obj) => {
            if (!obj.name) return;
            if (items.length >= limite) {
              truncated = true;
              stream.destroy();
              resolve({ items, truncated });
              return;
            }
            items.push({
              key: obj.name,
              sizeBytes: obj.size ?? 0,
              lastModified: obj.lastModified ?? new Date(0),
            });
          });
          stream.on('error', (err) => reject(err));
          stream.on('end', () => resolve({ items, truncated }));
        },
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error al listar objetos MinIO (${this.bucket}/${prefix}): ${msg}`);
      throw new AppException(
        ERRORES.STORAGE_UNAVAILABLE,
        502,
        'No fue posible listar objetos en el repositorio documental.',
      );
    }
  }

  async generatePresignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string> {
    const ttl = Math.min(expiresInSeconds, 900);
    try {
      await this.client.statObject(this.bucket, key);
      return await this.client.presignedGetObject(this.bucket, key, ttl);
    } catch (error) {
      if (error instanceof AppException) throw error;
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'NotFound' || code === 'NoSuchKey' || code === 'NoSuchBucket') {
        this.logger.error(`Objeto clínico ausente en MinIO (${this.bucket}/${key}): code=${code}`);
        throw new AppException(
          ERRORES.NOT_FOUND,
          404,
          'El archivo clínico solicitado no se encuentra disponible en el repositorio documental.',
        );
      }
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Fallo de conectividad/acceso MinIO en descarga (${key}): ${msg}`);
      throw new AppException(
        ERRORES.STORAGE_UNAVAILABLE,
        502,
        'El repositorio documental clínico no se encuentra disponible temporalmente.',
      );
    }
  }
}
