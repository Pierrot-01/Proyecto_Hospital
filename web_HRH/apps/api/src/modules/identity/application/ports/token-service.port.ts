export interface AccessTokenPayload {
  sub: string;
  sessionId: string;
  roles: string[];
  jti: string;
}

export interface RefreshToken {
  token: string;
  hash: string;
}

export interface TokenService {
  signAccess(payload: AccessTokenPayload, expiresInSeconds: number): Promise<string>;
  verifyAccess(token: string): Promise<AccessTokenPayload>;
  generateRefreshToken(sessionId?: string): RefreshToken;
  hashRefresh(token: string): string;
  generateCsrfToken(): { token: string; hash: string };
  hashCsrf(token: string): string;
}
