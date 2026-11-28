import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REDIS } from '../../../../shared/redis/redis.module';

/**
 * Límite por cuenta independiente del bloqueo en base de datos: frena la fuerza bruta
 * distribuida desde múltiples IP antes de que el bloqueo persistente se propague.
 */
@Injectable()
export class LoginRateLimiter {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  private clave(tipoDocumento: string, numeroDocumento: string): string {
    const huella = createHash('sha256')
      .update(`${tipoDocumento}:${numeroDocumento.toUpperCase()}`, 'utf8')
      .digest('hex');
    return `hhrh:login:acct:${huella}`;
  }

  async asegurarPermitido(tipoDocumento: string, numeroDocumento: string): Promise<void> {
    const actual = await this.redis.get(this.clave(tipoDocumento, numeroDocumento));
    const maximo = this.config.get('MAX_FAILED_ATTEMPTS', { infer: true });
    if (actual !== null && Number(actual) >= maximo) {
      throw new AppException(
        ERRORES.RATE_LIMITED,
        HttpStatus.TOO_MANY_REQUESTS,
        'Demasiados intentos. Intente nuevamente más tarde.',
      );
    }
  }

  async registrarFallo(tipoDocumento: string, numeroDocumento: string): Promise<void> {
    const clave = this.clave(tipoDocumento, numeroDocumento);
    const ventana = this.config.get('FAILED_ATTEMPTS_WINDOW_MINUTES', { infer: true }) * 60;
    const total = await this.redis.incr(clave);
    if (total === 1) {
      await this.redis.expire(clave, ventana);
    }
  }

  async limpiar(tipoDocumento: string, numeroDocumento: string): Promise<void> {
    await this.redis.del(this.clave(tipoDocumento, numeroDocumento));
  }
}
