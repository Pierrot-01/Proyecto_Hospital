export interface EvidenceStorage {
  ensureBucket(): Promise<void>;
  presignPut(input: {
    objectKey: string;
    mimeType: string;
    sizeBytes: number;
    expiresInSeconds: number;
  }): Promise<string>;
  presignGet(input: { objectKey: string; expiresInSeconds: number }): Promise<string>;
  statObject(objectKey: string): Promise<{ size: number; etag: string } | null>;
  /** Guarda un objeto ya validado por el servidor (spec 008: fotos de verificación). */
  putObject(objectKey: string, contenido: Buffer, mimeType: string): Promise<void>;
}
