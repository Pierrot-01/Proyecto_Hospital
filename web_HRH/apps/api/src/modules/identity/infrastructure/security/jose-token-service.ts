import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, jwtVerify, type JWTPayload, type KeyLike } from 'jose';
import type { Env } from '../../../../shared/config/env.schema';
import type {
  AccessTokenPayload,
  RefreshToken,
  TokenService,
} from '../../application/ports/token-service.port';

interface AccessClaims extends JWTPayload {
  sub: string;
  sessionId: string;
  roles: string[];
  jti: string;
}

@Injectable()
export class JoseTokenService implements TokenService {
  private readonly secreto: Uint8Array | null;
  private readonly privateKey: string | null;
  private readonly publicKey: string | null;
  private readonly issuer: string;
  private readonly audience: string;

  constructor(@Inject(ConfigService) private readonly config: ConfigService<Env, true>) {
    const secreto = this.config.get('JWT_ACCESS_SECRET', { infer: true });
    const privada = this.config.get('JWT_PRIVATE_KEY', { infer: true });
    const publica = this.config.get('JWT_PUBLIC_KEY', { infer: true });
    this.secreto = secreto ? new TextEncoder().encode(secreto) : null;
    this.privateKey = privada ?? null;
    this.publicKey = publica ?? null;
    this.issuer = this.config.get('JWT_ISSUER', { infer: true });
    this.audience = this.config.get('JWT_AUDIENCE', { infer: true });
  }

  async signAccess(payload: AccessTokenPayload, expiresInSeconds: number): Promise<string> {
    const builder = new SignJWT({
      sessionId: payload.sessionId,
      roles: payload.roles,
    })
      .setProtectedHeader({ alg: this.secreto ? 'HS256' : 'RS256', typ: 'JWT' })
      .setSubject(payload.sub)
      .setJti(payload.jti)
      .setIssuer(this.issuer)
      .setAudience(this.audience)
      .setIssuedAt()
      .setExpirationTime(`${expiresInSeconds}s`);

    if (this.secreto) {
      return builder.sign(this.secreto);
    }
    if (!this.privateKey) throw new Error('JWT_PRIVATE_KEY no configurada.');
    return builder.sign(await this.importarPrivada(this.privateKey));
  }

  async verifyAccess(token: string): Promise<AccessTokenPayload> {
    const clave = this.secreto
      ? this.secreto
      : this.publicKey
        ? await this.importarPublica(this.publicKey)
        : null;
    if (!clave) throw new Error('Clave JWT no configurada.');

    const { payload } = await jwtVerify<AccessClaims>(token, clave, {
      issuer: this.issuer,
      audience: this.audience,
      algorithms: [this.secreto ? 'HS256' : 'RS256'],
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sessionId !== 'string' ||
      typeof payload.jti !== 'string' ||
      !Array.isArray(payload.roles)
    ) {
      throw new Error('Token de acceso con claims inválidos.');
    }

    return {
      sub: payload.sub,
      sessionId: payload.sessionId,
      roles: payload.roles.filter((rol): rol is string => typeof rol === 'string'),
      jti: payload.jti,
    };
  }

  generateRefreshToken(sessionId?: string): RefreshToken {
    const aleatorio = randomBytes(32).toString('base64url');
    const token = sessionId ? `${sessionId}.${aleatorio}` : aleatorio;
    return { token, hash: this.hashRefresh(token) };
  }

  hashRefresh(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  generateCsrfToken(): { token: string; hash: string } {
    const token = randomUUID();
    return { token, hash: this.hashCsrf(token) };
  }

  hashCsrf(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  private async importarPrivada(pem: string): Promise<KeyLike> {
    const contenido = pem.replaceAll('\\n', '\n');
    const { importPKCS8 } = await import('jose');
    return importPKCS8(contenido, 'RS256');
  }

  private async importarPublica(pem: string): Promise<KeyLike> {
    const contenido = pem.replaceAll('\\n', '\n');
    const { importSPKI } = await import('jose');
    return importSPKI(contenido, 'RS256');
  }
}
