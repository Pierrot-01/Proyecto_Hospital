import { randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../application/ports/auditoria.service.port';
import type { PasswordHasher } from '../../application/ports/password-hasher.port';
import type { Reloj } from '../../application/ports/reloj.port';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import type { TokenService } from '../../application/ports/token-service.port';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import {
  AUDITORIA_SERVICE,
  PASSWORD_HASHER,
  RELOJ,
  SESION_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY,
} from '../../application/ports/tokens';
import { Sesion } from '../../domain/entities/sesion';
import type { RolCode } from '../../domain/entities/rol';
import type { Usuario } from '../../domain/entities/usuario';
import { PoliticaBloqueo } from '../../domain/services/politica-bloqueo';
import { PoliticaSesion } from '../../domain/value-objects/politica-sesion';
import { DocumentoIdentidad } from '../../domain/value-objects/documento-identidad';

export interface AutenticarUsuarioInput {
  tipoDocumento: 'DNI' | 'CE' | 'PASAPORTE';
  numeroDocumento: string;
  password: string;
  ip: string;
  userAgent: string | null;
}

export interface ResultadoAutenticacion {
  usuario: Usuario;
  roles: RolCode[];
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  expiraEn: Date;
}

@Injectable()
export class AutenticarUsuarioUseCase {
  private hashSenuelo: string | null = null;

  constructor(
    @Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository,
    @Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(input: AutenticarUsuarioInput): Promise<ResultadoAutenticacion> {
    const ahora = this.reloj.ahora();
    const documento = DocumentoIdentidad.crear(input.tipoDocumento, input.numeroDocumento);
    const usuario = await this.usuarios.findByDocument(
      documento.tipoDocumento,
      documento.numeroDocumento,
    );

    if (!usuario) {
      await this.verificarSenuelo(input.password);
      await this.auditar('LOGIN_FAILED', null, [], 'DENIED', input, {
        motivo: 'CREDENCIALES_INVALIDAS',
      });
      throw new AppException(
        ERRORES.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
        'Credenciales inválidas.',
      );
    }

    if (usuario.estaBloqueado(ahora)) {
      await this.auditar('LOGIN_BLOCKED', usuario.id, await this.roles(usuario.id), 'DENIED', input, {
        motivo: 'CUENTA_BLOQUEADA',
      });
      throw new AppException(
        ERRORES.ACCOUNT_LOCKED,
        423,
        'La cuenta está bloqueada temporalmente. Intente más tarde.',
      );
    }

    // estaHabilitado admite un bloqueo temporal ya vencido: si no, la cuenta quedaría
    // bloqueada para siempre aunque hayan pasado los minutos del bloqueo.
    if (!usuario.estaHabilitado(ahora)) {
      await this.auditar('LOGIN_FAILED', usuario.id, await this.roles(usuario.id), 'DENIED', input, {
        motivo: 'CUENTA_INACTIVA',
      });
      throw new AppException(
        ERRORES.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
        'Credenciales inválidas.',
      );
    }

    const passwordValida = await this.hasher.verify(usuario.passwordHash, input.password);
    if (!passwordValida) {
      const politica = new PoliticaBloqueo(
        this.config.get('MAX_FAILED_ATTEMPTS', { infer: true }),
        this.config.get('FAILED_ATTEMPTS_WINDOW_MINUTES', { infer: true }),
        this.config.get('LOCK_DURATION_MINUTES', { infer: true }),
      );
      const actualizado = politica.registrarFallo(usuario, ahora);
      await this.usuarios.save(actualizado);
      const bloqueado = actualizado.estaBloqueado(ahora);
      const roles = await this.roles(usuario.id);
      await this.auditar(
        bloqueado ? 'LOGIN_BLOCKED' : 'LOGIN_FAILED',
        usuario.id,
        roles,
        'DENIED',
        input,
        {
          motivo: bloqueado ? 'BLOQUEO_POR_INTENTOS' : 'CREDENCIALES_INVALIDAS',
          intentos_fallidos: actualizado.intentosFallidos,
        },
      );
      if (bloqueado) {
        throw new AppException(
          ERRORES.ACCOUNT_LOCKED,
          423,
          'La cuenta está bloqueada temporalmente. Intente más tarde.',
        );
      }
      throw new AppException(
        ERRORES.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
        'Credenciales inválidas.',
      );
    }

    const roles = await this.roles(usuario.id);
    const sessionId = randomUUID();
    const refresh = this.tokens.generateRefreshToken(sessionId);
    const csrf = this.tokens.generateCsrfToken();
    const politicaSesion = new PoliticaSesion(
      this.config.get('SESSION_IDLE_TTL_SECONDS', { infer: true }) * 1000,
      this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true }) * 1000,
    );
    const sesion = new Sesion({
      id: sessionId,
      usuarioId: usuario.id,
      refreshTokenHash: refresh.hash,
      csrfSecretHash: csrf.hash,
      ipOrigen: input.ip,
      userAgent: input.userAgent ? input.userAgent.slice(0, 400) : null,
      estado: 'ACTIVA',
      creadaEn: ahora,
      ultimoUsoEn: ahora,
      expiraAbsolutaEn: politicaSesion.expiracionAbsoluta(ahora),
      revocadaEn: null,
      motivoRevocacion: null,
    });

    const exitoso = usuario.conAccesoExitoso(ahora);
    await this.usuarios.save(exitoso);
    await this.sesiones.create(sesion);

    const accessToken = await this.tokens.signAccess(
      {
        sub: usuario.id,
        sessionId,
        roles,
        jti: randomUUID(),
      },
      this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
    );

    await this.auditar('LOGIN_SUCCESS', usuario.id, roles, 'SUCCESS', input, {
      session_id: sessionId,
    });

    return {
      usuario: exitoso,
      roles,
      sessionId,
      accessToken,
      refreshToken: refresh.token,
      expiraEn: sesion.expiraAbsolutaEn,
    };
  }

  private async roles(usuarioId: string): Promise<RolCode[]> {
    return this.usuarios.findRoles(usuarioId);
  }

  private async verificarSenuelo(password: string): Promise<void> {
    if (!this.hashSenuelo) {
      this.hashSenuelo = await this.hasher.hash('senuelo-invalido-para-igualar-tiempo');
    }
    await this.hasher.verify(this.hashSenuelo, password);
  }

  private async auditar(
    tipoEvento: string,
    actorUsuarioId: string | null,
    actorRoles: readonly string[],
    resultado: 'SUCCESS' | 'DENIED' | 'ERROR',
    input: AutenticarUsuarioInput,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditoria.append({
      tipoEvento,
      actorUsuarioId,
      actorRoles,
      accion: 'LOGIN',
      recursoTipo: 'SESSION',
      recursoId: null,
      resultado,
      ipOrigen: input.ip,
      userAgent: input.userAgent,
      metadata,
    });
  }
}
