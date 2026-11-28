export interface RevocationList {
  revokeSession(sessionId: string, ttlSeconds: number): Promise<void>;
  revokeRepresentation(representacionId: string, ttlSeconds: number): Promise<void>;
  isSessionRevoked(sessionId: string): Promise<boolean>;
  isRepresentationRevoked(representacionId: string): Promise<boolean>;
}
