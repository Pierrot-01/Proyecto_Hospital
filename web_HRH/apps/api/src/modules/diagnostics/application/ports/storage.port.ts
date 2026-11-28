export interface StoredObjectInfo {
  key: string;
  sizeBytes: number;
  lastModified: Date;
}

export interface StoragePort {
  getConfiguredBucket?(): string;
  uploadFile(key: string, buffer: Buffer, mimeType: string): Promise<void>;
  deleteFile(key: string): Promise<void>;
  deleteFileIfPresent?(key: string, expectedBucket?: string): Promise<'DELETED' | 'ALREADY_ABSENT'>;
  listObjects?(
    prefix: string,
    maxKeys: number,
  ): Promise<{ items: StoredObjectInfo[]; truncated: boolean }>;
  generatePresignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string>;
}
