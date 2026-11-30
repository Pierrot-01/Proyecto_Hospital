import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'minio';
import type { Env } from '../../../../shared/config/env.schema';
import { MINIO } from '../../../../shared/storage/minio.module';
import type { EvidenceStorage } from '../../application/ports/evidence-storage.port';

@Injectable()
export class MinioEvidenceAdapter implements EvidenceStorage {
  private readonly logger = new Logger(MinioEvidenceAdapter.name);
  private readonly bucket: string;

  constructor(
    @Inject(MINIO) private readonly client: Client,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {
    this.bucket = this.config.get('MINIO_BUCKET_EVIDENCE', { infer: true });
  }

  async ensureBucket(): Promise<void> {
    const existe = await this.client.bucketExists(this.bucket);
    if (!existe) {
      await this.client.makeBucket(this.bucket);
      this.logger.log(`Bucket de evidencias creado: ${this.bucket}`);
    }
  }

  async presignPut(input: {
    objectKey: string;
    mimeType: string;
    sizeBytes: number;
    expiresInSeconds: number;
  }): Promise<string> {
    void input.mimeType;
    void input.sizeBytes;
    const ttl = Math.min(input.expiresInSeconds, 900);
    return this.client.presignedPutObject(this.bucket, input.objectKey, ttl);
  }

  async presignGet(input: { objectKey: string; expiresInSeconds: number }): Promise<string> {
    const ttl = Math.min(input.expiresInSeconds, 900);
    return this.client.presignedGetObject(this.bucket, input.objectKey, ttl);
  }

  async statObject(objectKey: string): Promise<{ size: number; etag: string } | null> {
    try {
      const stat = await this.client.statObject(this.bucket, objectKey);
      return { size: stat.size, etag: stat.etag };
    } catch {
      return null;
    }
  }

  async putObject(objectKey: string, contenido: Buffer, mimeType: string): Promise<void> {
    await this.ensureBucket();
    await this.client.putObject(this.bucket, objectKey, contenido, contenido.length, {
      'Content-Type': mimeType,
    });
  }
}
