import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';

interface CsrfPayload {
  nonce: string;
  exp: number;
  sid?: string;
}

export interface CsrfTokenEmitido {
  csrfToken: string;
  expiresAt: Date;
}

const TTL_MS = 30 * 60 * 1000;

@Injectable()
export class CsrfService {
  constructor(@Inject(ConfigService) private readonly config: ConfigService<Env, true>) {}

  private get secreto(): string {
    return this.config.get('CSRF_SECRET', { infer: true });
  }

  emitir(sessionId?: string): CsrfTokenEmitido {
    const exp = Date.now() + TTL_MS;
    const payload: CsrfPayload = { nonce: randomBytes(32).toString('base64url'), exp };
    if (sessionId) payload.sid = sessionId;
    const cuerpo = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const firma = this.firmar(cuerpo);
    return {
      csrfToken: `${cuerpo}.${firma}`,
      expiresAt: new Date(exp),
    };
  }

  verificar(token: string | undefined, sessionId: string | undefined): boolean {
    if (!token) return false;
    const partes = token.split('.');
    if (partes.length !== 2) return false;
    const [cuerpo, firma] = partes;
    if (!cuerpo || !firma) return false;

    const esperada = this.firmar(cuerpo);
    if (!this.compararTiempoConstante(esperada, firma)) return false;

    let payload: CsrfPayload;
    try {
      payload = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')) as CsrfPayload;
    } catch {
      return false;
    }
    if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) return false;
    if (typeof payload.nonce !== 'string' || payload.nonce.length < 16) return false;
    if (sessionId !== undefined && payload.sid !== sessionId) return false;
    return true;
  }

  private firmar(cuerpo: string): string {
    return createHmac('sha256', this.secreto).update(cuerpo).digest('base64url');
  }

  private compararTiempoConstante(a: string, b: string): boolean {
    const bufferA = Buffer.from(a, 'utf8');
    const bufferB = Buffer.from(b, 'utf8');
    if (bufferA.length !== bufferB.length) return false;
    return timingSafeEqual(bufferA, bufferB);
  }
}
