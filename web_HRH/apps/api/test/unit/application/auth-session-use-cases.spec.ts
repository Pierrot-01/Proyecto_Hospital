import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../../src/shared/config/env.schema';
import { AppException } from '../../../src/shared/http/app.exception';
import { AutenticarUsuarioUseCase } from '../../../src/modules/identity/application/use-cases/autenticar-usuario.usecase';
import { RevocarSesionUseCase } from '../../../src/modules/identity/application/use-cases/revocar-sesion.usecase';
import { RenovarSesionUseCase } from '../../../src/modules/identity/application/use-cases/renovar-sesion.usecase';
import { Usuario } from '../../../src/modules/identity/domain/entities/usuario';
import { Sesion } from '../../../src/modules/identity/domain/entities/sesion';
import type { UsuarioRepository } from '../../../src/modules/identity/application/ports/usuario.repository';
import type { SesionRepository } from '../../../src/modules/identity/application/ports/sesion.repository';
import type { PasswordHasher } from '../../../src/modules/identity/application/ports/password-hasher.port';
import type { TokenService } from '../../../src/modules/identity/application/ports/token-service.port';
import type { Reloj } from '../../../src/modules/identity/application/ports/reloj.port';
import type { AuditoriaServicePort } from '../../../src/modules/identity/application/ports/auditoria.service.port';
import type { RevocationList } from '../../../src/modules/identity/application/ports/revocation-list.port';

describe('Auth & Session Use Cases (Login, Revocación, Reuso y Expiración)', () => {
  const ahora = new Date('2026-11-22T12:00:00.000Z');

  let mockConfig: Partial<ConfigService<Env, true>>;
  let mockUsuarios: Partial<UsuarioRepository>;
  let mockSesiones: Partial<SesionRepository>;
  let mockHasher: Partial<PasswordHasher>;
  let mockTokens: Partial<TokenService>;
  let mockReloj: Partial<Reloj>;
  let mockAuditoria: Partial<AuditoriaServicePort>;
  let mockRevocaciones: Partial<RevocationList>;

  const usuarioActivo = new Usuario({
    id: 'user-uuid-1',
    tipoDocumento: 'DNI',
    numeroDocumento: '12345678',
    nombres: 'Juan',
    apellidos: 'Pérez',
    email: 'juan@hospital.pe',
    telefono: '999999999',
    passwordHash: 'hash-bcrypt-valido',
    estado: 'ACTIVO',
    intentosFallidos: 0,
    ultimoFalloEn: null,
    bloqueadoHasta: null,
    passwordCambiadoEn: null,
    ultimoAccesoEn: null,
    creadoEn: new Date('2026-01-01'),
    actualizadoEn: new Date('2026-01-01'),
    version: 1,
  });

  beforeEach(() => {
    vi.clearAllMocks();

    mockConfig = {
      get: vi.fn((key: string) => {
        if (key === 'MAX_FAILED_ATTEMPTS') return 5;
        if (key === 'FAILED_ATTEMPTS_WINDOW_MINUTES') return 15;
        if (key === 'LOCK_DURATION_MINUTES') return 30;
        if (key === 'SESSION_IDLE_TTL_SECONDS') return 900;
        if (key === 'SESSION_ABSOLUTE_TTL_SECONDS') return 28800;
        if (key === 'JWT_ACCESS_TTL_SECONDS') return 900;
        return undefined;
      }) as never,
    };

    mockUsuarios = {
      findByDocument: vi.fn().mockResolvedValue(usuarioActivo),
      findById: vi.fn().mockResolvedValue(usuarioActivo),
      findRoles: vi.fn().mockResolvedValue(['PACIENTE']),
      save: vi.fn().mockResolvedValue(undefined),
    };

    mockSesiones = {
      create: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn(),
      markStatus: vi.fn().mockResolvedValue(undefined),
      revokeAllByUser: vi.fn().mockResolvedValue(undefined),
      rotate: vi.fn().mockResolvedValue(undefined),
    };

    mockHasher = {
      hash: vi.fn().mockResolvedValue('hash-senuelo'),
      verify: vi.fn().mockResolvedValue(true),
    };

    mockTokens = {
      generateRefreshToken: vi.fn().mockReturnValue({ token: 'sess-1.refresh-secret', hash: 'refresh-hash-1' }),
      generateCsrfToken: vi.fn().mockReturnValue({ token: 'csrf-token-1', hash: 'csrf-hash-1' }),
      signAccess: vi.fn().mockResolvedValue('jwt-access-token-firmado'),
      hashRefresh: vi.fn().mockReturnValue('refresh-hash-1'),
    };

    mockReloj = {
      ahora: () => ahora,
    };

    mockAuditoria = {
      append: vi.fn().mockResolvedValue(undefined),
    };

    mockRevocaciones = {
      revokeSession: vi.fn().mockResolvedValue(undefined),
      isSessionRevoked: vi.fn().mockResolvedValue(false),
    };
  });

  describe('AutenticarUsuarioUseCase', () => {
    it('inicia sesión exitosamente para credenciales válidas y audita LOGIN_SUCCESS', async () => {
      const useCase = new AutenticarUsuarioUseCase(
        mockUsuarios as UsuarioRepository,
        mockSesiones as SesionRepository,
        mockHasher as PasswordHasher,
        mockTokens as TokenService,
        mockReloj as Reloj,
        mockAuditoria as AuditoriaServicePort,
        mockConfig as ConfigService<Env, true>,
      );

      const resultado = await useCase.execute({
        tipoDocumento: 'DNI',
        numeroDocumento: '12345678',
        password: 'Password123!',
        ip: '127.0.0.1',
        userAgent: 'Mozilla/5.0 Test',
      });

      expect(resultado.accessToken).toBe('jwt-access-token-firmado');
      expect(resultado.refreshToken).toContain('sess-1.refresh-secret');
      expect(mockSesiones.create).toHaveBeenCalledOnce();
      expect(mockAuditoria.append).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoEvento: 'LOGIN_SUCCESS',
          resultado: 'SUCCESS',
          actorUsuarioId: 'user-uuid-1',
        }),
      );
    });

    it('deniega acceso y ejecuta hash señuelo si el usuario no existe', async () => {
      mockUsuarios.findByDocument = vi.fn().mockResolvedValue(null);

      const useCase = new AutenticarUsuarioUseCase(
        mockUsuarios as UsuarioRepository,
        mockSesiones as SesionRepository,
        mockHasher as PasswordHasher,
        mockTokens as TokenService,
        mockReloj as Reloj,
        mockAuditoria as AuditoriaServicePort,
        mockConfig as ConfigService<Env, true>,
      );

      await expect(
        useCase.execute({
          tipoDocumento: 'DNI',
          numeroDocumento: '00000000',
          password: 'Password123!',
          ip: '127.0.0.1',
          userAgent: null,
        }),
      ).rejects.toThrow(AppException);

      expect(mockHasher.verify).toHaveBeenCalled(); // Protección contra timing attacks
      expect(mockAuditoria.append).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoEvento: 'LOGIN_FAILED',
          resultado: 'DENIED',
        }),
      );
    });

    it('rechaza con HTTP 423 si la cuenta está temporalmente bloqueada', async () => {
      const usuarioBloqueado = new Usuario({
        id: 'user-uuid-1',
        tipoDocumento: 'DNI',
        numeroDocumento: '12345678',
        nombres: 'Juan',
        apellidos: 'Pérez',
        email: 'juan@hospital.pe',
        telefono: '999999999',
        passwordHash: 'hash-bcrypt-valido',
        estado: 'BLOQUEADO',
        intentosFallidos: 5,
        ultimoFalloEn: ahora,
        bloqueadoHasta: new Date(ahora.getTime() + 10 * 60 * 1000), // Bloqueado por 10 min más
        passwordCambiadoEn: null,
        ultimoAccesoEn: null,
        creadoEn: new Date('2026-01-01'),
        actualizadoEn: new Date('2026-01-01'),
        version: 1,
      });
      mockUsuarios.findByDocument = vi.fn().mockResolvedValue(usuarioBloqueado);

      const useCase = new AutenticarUsuarioUseCase(
        mockUsuarios as UsuarioRepository,
        mockSesiones as SesionRepository,
        mockHasher as PasswordHasher,
        mockTokens as TokenService,
        mockReloj as Reloj,
        mockAuditoria as AuditoriaServicePort,
        mockConfig as ConfigService<Env, true>,
      );

      await expect(
        useCase.execute({
          tipoDocumento: 'DNI',
          numeroDocumento: '12345678',
          password: 'Password123!',
          ip: '127.0.0.1',
          userAgent: null,
        }),
      ).rejects.toThrow('La cuenta está bloqueada temporalmente');

      expect(mockAuditoria.append).toHaveBeenCalledWith(
        expect.objectContaining({ tipoEvento: 'LOGIN_BLOCKED' }),
      );
    });
  });

  describe('RevocarSesionUseCase', () => {
    const sesionActiva = new Sesion({
      id: 'sess-uuid-10',
      usuarioId: 'user-uuid-1',
      refreshTokenHash: 'hash-refresh-10',
      csrfSecretHash: 'hash-csrf-10',
      ipOrigen: '127.0.0.1',
      userAgent: 'Test Agent',
      estado: 'ACTIVA',
      creadaEn: ahora,
      ultimoUsoEn: ahora,
      expiraAbsolutaEn: new Date(ahora.getTime() + 28800 * 1000),
      revocadaEn: null,
      motivoRevocacion: null,
    });

    it('revoca la sesión propia actualizando estado en base de datos y lista de revocación Redis', async () => {
      mockSesiones.findById = vi.fn().mockResolvedValue(sesionActiva);

      const useCase = new RevocarSesionUseCase(
        mockSesiones as SesionRepository,
        mockRevocaciones as RevocationList,
        mockReloj as Reloj,
        mockAuditoria as AuditoriaServicePort,
        mockConfig as ConfigService<Env, true>,
      );

      await useCase.execute({
        actorUsuarioId: 'user-uuid-1',
        actorRoles: ['PACIENTE'],
        objetivoSessionId: 'sess-uuid-10',
        ip: '127.0.0.1',
        userAgent: 'Test Agent',
      });

      expect(mockSesiones.markStatus).toHaveBeenCalledWith(
        'sess-uuid-10',
        'REVOCADA',
        ahora,
        'REVOCADA_POR_USUARIO',
      );
      expect(mockRevocaciones.revokeSession).toHaveBeenCalledWith('sess-uuid-10', expect.any(Number));
      expect(mockAuditoria.append).toHaveBeenCalledWith(
        expect.objectContaining({ tipoEvento: 'SESSION_REVOKED', recursoId: 'sess-uuid-10' }),
      );
    });

    it('deniega revocación con FORBIDDEN si un usuario intenta revocar la sesión de otra persona', async () => {
      mockSesiones.findById = vi.fn().mockResolvedValue(sesionActiva); // pertenece a user-uuid-1

      const useCase = new RevocarSesionUseCase(
        mockSesiones as SesionRepository,
        mockRevocaciones as RevocationList,
        mockReloj as Reloj,
        mockAuditoria as AuditoriaServicePort,
        mockConfig as ConfigService<Env, true>,
      );

      await expect(
        useCase.execute({
          actorUsuarioId: 'user-ajeno-uuid-99',
          actorRoles: ['PACIENTE'],
          objetivoSessionId: 'sess-uuid-10',
          ip: '127.0.0.1',
          userAgent: null,
        }),
      ).rejects.toThrow(AppException);

      expect(mockSesiones.markStatus).not.toHaveBeenCalled();
      expect(mockRevocaciones.revokeSession).not.toHaveBeenCalled();
    });
  });

  describe('RenovarSesionUseCase', () => {
    it('detecta reuso de refresh token, revoca todas las sesiones del usuario y audita SESSION_REUSE_DETECTED', async () => {
      const sesionExistente = new Sesion({
        id: 'sess-uuid-20',
        usuarioId: 'user-uuid-1',
        refreshTokenHash: 'hash-legitimo-actual',
        csrfSecretHash: 'hash-csrf-20',
        ipOrigen: '127.0.0.1',
        userAgent: 'Test Agent',
        estado: 'ACTIVA',
        creadaEn: ahora,
        ultimoUsoEn: ahora,
        expiraAbsolutaEn: new Date(ahora.getTime() + 28800 * 1000),
        revocadaEn: null,
        motivoRevocacion: null,
      });

      mockSesiones.findById = vi.fn().mockResolvedValue(sesionExistente);
      mockTokens.hashRefresh = vi.fn().mockReturnValue('hash-token-antiguo-robado'); // Discrepancia

      const useCase = new RenovarSesionUseCase(
        mockSesiones as SesionRepository,
        mockUsuarios as UsuarioRepository,
        mockTokens as TokenService,
        mockRevocaciones as RevocationList,
        mockReloj as Reloj,
        mockAuditoria as AuditoriaServicePort,
        mockConfig as ConfigService<Env, true>,
      );

      await expect(
        useCase.execute({
          refreshToken: 'sess-uuid-20.token-robado',
          ip: '127.0.0.1',
          userAgent: null,
        }),
      ).rejects.toThrow(AppException);

      expect(mockSesiones.revokeAllByUser).toHaveBeenCalledWith(
        'user-uuid-1',
        ahora,
        'REUSE_DETECTADO',
      );
      expect(mockRevocaciones.revokeSession).toHaveBeenCalledWith('sess-uuid-20', 28800);
      expect(mockAuditoria.append).toHaveBeenCalledWith(
        expect.objectContaining({ tipoEvento: 'SESSION_REUSE_DETECTED', resultado: 'DENIED' }),
      );
    });

    it('marca EXPIRADA si la sesión superó el límite de inactividad de 15 minutos', async () => {
      const sesionInactiva = new Sesion({
        id: 'sess-uuid-30',
        usuarioId: 'user-uuid-1',
        refreshTokenHash: 'refresh-hash-1',
        csrfSecretHash: 'hash-csrf-30',
        ipOrigen: '127.0.0.1',
        userAgent: 'Test Agent',
        estado: 'ACTIVA',
        creadaEn: new Date(ahora.getTime() - 3600 * 1000),
        ultimoUsoEn: new Date(ahora.getTime() - 20 * 60 * 1000), // Inactiva por 20 minutos (> 15 min)
        expiraAbsolutaEn: new Date(ahora.getTime() + 20000 * 1000),
        revocadaEn: null,
        motivoRevocacion: null,
      });

      mockSesiones.findById = vi.fn().mockResolvedValue(sesionInactiva);

      const useCase = new RenovarSesionUseCase(
        mockSesiones as SesionRepository,
        mockUsuarios as UsuarioRepository,
        mockTokens as TokenService,
        mockRevocaciones as RevocationList,
        mockReloj as Reloj,
        mockAuditoria as AuditoriaServicePort,
        mockConfig as ConfigService<Env, true>,
      );

      await expect(
        useCase.execute({
          refreshToken: 'sess-uuid-30.token-valido',
          ip: '127.0.0.1',
          userAgent: null,
        }),
      ).rejects.toThrow(AppException);

      expect(mockSesiones.markStatus).toHaveBeenCalledWith(
        'sess-uuid-30',
        'EXPIRADA',
        ahora,
        'EXPIRACION',
      );
      expect(mockAuditoria.append).toHaveBeenCalledWith(
        expect.objectContaining({ tipoEvento: 'SESSION_EXPIRED', resultado: 'DENIED' }),
      );
    });
  });
});
