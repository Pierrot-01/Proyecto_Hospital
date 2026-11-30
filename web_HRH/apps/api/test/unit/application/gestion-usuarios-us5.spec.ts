import { createHash } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../../src/shared/config/env.schema';
import { ActualizarUsuarioUseCase } from '../../../src/modules/identity/application/use-cases/actualizar-usuario.usecase';
import { AsignarRolesUseCase } from '../../../src/modules/identity/application/use-cases/asignar-roles.usecase';
import { CrearUsuarioUseCase } from '../../../src/modules/identity/application/use-cases/crear-usuario.usecase';
import type { EntradaEventoAuditoria } from '../../../src/modules/identity/application/ports/auditoria.service.port';
import type {
  IdentityTransaction,
  IdentityUnitOfWork,
  TransactionalRepresentacionRepository,
  TransactionalUsuarioRepository,
} from '../../../src/modules/identity/application/ports/identity-unit-of-work.port';
import type { PasswordHasher } from '../../../src/modules/identity/application/ports/password-hasher.port';
import type { PasswordResetRepository } from '../../../src/modules/identity/application/ports/password-reset.repository';
import type { Reloj } from '../../../src/modules/identity/application/ports/reloj.port';
import type { RevocationList } from '../../../src/modules/identity/application/ports/revocation-list.port';
import type { RolRepository } from '../../../src/modules/identity/application/ports/rol.repository';
import type { SesionRepository } from '../../../src/modules/identity/application/ports/sesion.repository';
import type { TokenService } from '../../../src/modules/identity/application/ports/token-service.port';
import type { RolCode } from '../../../src/modules/identity/domain/entities/rol';
import { Usuario } from '../../../src/modules/identity/domain/entities/usuario';

class IdentityUnitOfWorkEnMemoria implements IdentityUnitOfWork {
  usuarios = new Map<string, Usuario>();
  rolesMap = new Map<string, RolCode[]>();
  sesionesActivas = new Map<string, Array<{ id: string }>>();
  resetTokens: Array<{
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
  }> = [];
  outbox: Array<{ eventType: string; payload: Record<string, unknown> }> = [];
  auditoriaEventos: EntradaEventoAuditoria[] = [];

  private colaMutex: Promise<void> = Promise.resolve();
  onLockAcquired?: () => Promise<void>;

  async execute<T>(operation: (tx: IdentityTransaction) => Promise<T>): Promise<T> {
    let liberar!: () => void;
    const previo = this.colaMutex;
    this.colaMutex = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    await previo;

    // Instantánea para simular rollback completo si la transacción lanza error
    const snapUsuarios = new Map(this.usuarios);
    const snapRoles = new Map(
      [...this.rolesMap.entries()].map(([k, v]) => [k, [...v] as RolCode[]]),
    );
    const snapSesiones = new Map(
      [...this.sesionesActivas.entries()].map(([k, v]) => [k, [...v]]),
    );
    const snapReset = [...this.resetTokens.map((t) => ({ ...t }))];
    const snapOutbox = [...this.outbox];
    const snapAudit = [...this.auditoriaEventos];

    try {
      const usuariosTx: Partial<TransactionalUsuarioRepository> = {
        findById: async (id) => this.usuarios.get(id) ?? null,
        findByIdForUpdate: async (id) => this.usuarios.get(id) ?? null,
        findByDocument: async (tipo, numero) => {
          for (const u of this.usuarios.values()) {
            if (u.tipoDocumento === tipo && u.numeroDocumento === numero.toUpperCase()) return u;
          }
          return null;
        },
        findByEmail: async (email) => {
          for (const u of this.usuarios.values()) {
            if (u.email?.toLowerCase() === email.toLowerCase()) return u;
          }
          return null;
        },
        findRoles: async (userId) => [...(this.rolesMap.get(userId) ?? [])],
        create: async (usuario) => {
          this.usuarios.set(usuario.id, usuario);
        },
        save: async (usuario) => {
          const actual = this.usuarios.get(usuario.id);
          if (!actual || usuario.version !== actual.version + 1) {
            throw new Error('Conflicto de concurrencia al actualizar el usuario.');
          }
          this.usuarios.set(usuario.id, usuario);
        },
        countActiveAdmins: async () => {
          let total = 0;
          for (const [uid, r] of this.rolesMap.entries()) {
            const u = this.usuarios.get(uid);
            if (u?.estado === 'ACTIVO' && r.includes('ADMINISTRADOR')) total += 1;
          }
          return total;
        },
      };

      const rolesTx: Partial<RolRepository> = {
        assignRoles: async (userId, roles) => {
          this.rolesMap.set(userId, [...roles]);
        },
      };

      const sesionesTx: Partial<SesionRepository> = {
        listActiveByUser: async (uid) => (this.sesionesActivas.get(uid) ?? []) as never,
        revokeAllByUser: async (uid) => {
          this.sesionesActivas.set(uid, []);
        },
      };

      const tokensResetTx: Partial<PasswordResetRepository> = {
        create: async (input) => {
          for (const t of this.resetTokens) {
            if (t.userId === input.userId && t.usedAt === null) t.usedAt = input.ahora;
          }
          this.resetTokens.push({
            id: input.id,
            userId: input.userId,
            tokenHash: input.tokenHash,
            expiresAt: input.expiresAt,
            usedAt: null,
          });
        },
        invalidateActiveForUser: async (uid, ahora) => {
          for (const t of this.resetTokens) {
            if (t.userId === uid && t.usedAt === null) t.usedAt = ahora;
          }
        },
      };

      const tx: IdentityTransaction = {
        lockActiveAdmins: async (ahora: Date) => {
          if (this.onLockAcquired) {
            await this.onLockAcquired();
          }
          const activos: string[] = [];
          for (const [uid, roles] of this.rolesMap.entries()) {
            const u = this.usuarios.get(uid);
            if (u && u.puedeAutenticarse(ahora) && roles.includes('ADMINISTRADOR')) {
              activos.push(uid);
            }
          }
          return activos;
        },
        usuarios: usuariosTx as TransactionalUsuarioRepository,
        roles: rolesTx as RolRepository,
        sesiones: sesionesTx as SesionRepository,
        tokensReset: tokensResetTx as PasswordResetRepository,
        representaciones: {} as TransactionalRepresentacionRepository,
        registro: {} as IdentityTransaction['registro'],
        outbox: {
          enqueue: async (eventType, payload) => {
            this.outbox.push({ eventType, payload });
          },
        },
        auditoria: {
          append: async (evento) => {
            this.auditoriaEventos.push(evento);
          },
        },
      };

      return await operation(tx);
    } catch (error) {
      this.usuarios = snapUsuarios;
      this.rolesMap = snapRoles;
      this.sesionesActivas = snapSesiones;
      this.resetTokens = snapReset;
      this.outbox = snapOutbox;
      this.auditoriaEventos = snapAudit;
      throw error;
    } finally {
      liberar();
    }
  }
}

describe('Gobierno de Cuentas, Acceso Inicial y Último Administrador (US5 - FR-028 a FR-030)', () => {
  let uow: IdentityUnitOfWorkEnMemoria;
  let passwordHasher: PasswordHasher;
  let revocationList: RevocationList;
  let tokenService: Pick<TokenService, 'hashRefresh'>;
  let configService: ConfigService<Env, true>;
  let reloj: Reloj;

  const ahora = new Date('2026-11-26T10:00:00Z');

  beforeEach(() => {
    uow = new IdentityUnitOfWorkEnMemoria();
    passwordHasher = {
      hash: vi.fn(async (plain: string) => `$argon2id$v=19$m=65536,t=3,p=1$${plain.length}`),
      verify: vi.fn(async () => false),
      needsRehash: vi.fn(() => false),
    };
    revocationList = {
      revokeSession: vi.fn().mockResolvedValue(undefined),
      revokeRepresentation: vi.fn().mockResolvedValue(undefined),
      isSessionRevoked: vi.fn().mockResolvedValue(false),
      isRepresentationRevoked: vi.fn().mockResolvedValue(false),
    };
    tokenService = {
      hashRefresh: (raw: string) => createHash('sha256').update(raw).digest('hex'),
    };
    configService = {
      get: vi.fn((key: string) => {
        if (key === 'SESSION_ABSOLUTE_TTL_SECONDS') return 28800;
        if (key === 'PASSWORD_RESET_TTL_MINUTES') return 30;
        return undefined;
      }),
    } as unknown as ConfigService<Env, true>;
    reloj = { ahora: () => ahora };
  });

  function sembrarAdminActivo(id: string, doc: string, email: string): Usuario {
    const admin = new Usuario({
      id,
      tipoDocumento: 'DNI',
      numeroDocumento: doc,
      nombres: 'Admin',
      apellidos: id,
      email,
      telefono: null,
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=1$semilla-admin-hash-60-caracteres-ok',
      estado: 'ACTIVO',
      intentosFallidos: 0,
      ultimoFalloEn: null,
      bloqueadoHasta: null,
      passwordCambiadoEn: ahora,
      ultimoAccesoEn: null,
      creadoEn: ahora,
      actualizadoEn: ahora,
      version: 1,
    });
    uow.usuarios.set(admin.id, admin);
    uow.rolesMap.set(admin.id, ['ADMINISTRADOR']);
    uow.sesionesActivas.set(admin.id, [{ id: `sesion-${id}` }]);
    return admin;
  }

  describe('CrearUsuarioUseCase y Acceso Inicial en Activación (FR-028, FR-006)', () => {
    it('crea la cuenta en estado INACTIVO sin clave predeterminada y al activarla encola un token de un solo uso (30 min) vía Outbox sin exponerlo', async () => {
      sembrarAdminActivo('admin-1', '00000001', 'admin1@hhrh.gob.pe');

      const crearUseCase = new CrearUsuarioUseCase(uow, passwordHasher, reloj);
      const actualizarUseCase = new ActualizarUsuarioUseCase(
        uow,
        revocationList,
        tokenService as TokenService,
        reloj,
        configService,
      );

      const creado = await crearUseCase.execute({
        request: {
          documentType: 'DNI',
          documentNumber: '72345678',
          firstName: 'Rosa',
          lastName: 'Salazar',
          email: 'rosa.salazar@hhrh.gob.pe',
          phone: '987654321',
          roles: ['LABORATORIO'],
        },
        actorUserId: 'admin-1',
        actorRoles: ['ADMINISTRADOR'],
        ipOrigin: '192.168.1.50',
      });

      expect(creado.status).toBe('INACTIVO');
      expect(creado.roles).toEqual(['LABORATORIO']);
      expect(uow.usuarios.get(creado.id)?.passwordCambiadoEn).toBeNull();
      expect(uow.outbox).toHaveLength(0);
      expect(uow.auditoriaEventos).toContainEqual(
        expect.objectContaining({
          tipoEvento: 'ACCOUNT_CREATED',
          accion: 'CREAR_USUARIO',
          resultado: 'SUCCESS',
        }),
      );

      // Activación administrativa despacha el mecanismo de primer acceso de un solo uso
      const activado = await actualizarUseCase.execute({
        userId: creado.id,
        request: { status: 'ACTIVO' },
        actorUserId: 'admin-1',
        actorRoles: ['ADMINISTRADOR'],
        ipOrigin: '192.168.1.50',
      });

      expect(activado.status).toBe('ACTIVO');
      expect(uow.resetTokens).toHaveLength(1);
      expect(uow.outbox).toHaveLength(1);
      expect(uow.outbox[0]?.eventType).toBe('PASSWORD_RESET_REQUESTED');

      const rawToken = String(uow.outbox[0]?.payload.token ?? '');
      expect(rawToken.length).toBeGreaterThanOrEqual(32);
      expect(uow.resetTokens[0]!.tokenHash).toBe(tokenService.hashRefresh(rawToken));
      expect(uow.resetTokens[0]!.expiresAt.getTime() - ahora.getTime()).toBe(30 * 60_000);

      // Jamás exponer el token en respuesta ni en auditoría
      expect(JSON.stringify(activado)).not.toContain(rawToken);
      expect(JSON.stringify(uow.auditoriaEventos)).not.toContain(rawToken);
    });

    it('rechaza activar (422) una cuenta sin contraseña inicial si carece de correo registrado, evitando cuentas activas inaccesibles', async () => {
      sembrarAdminActivo('admin-1', '00000001', 'admin1@hhrh.gob.pe');

      const crearUseCase = new CrearUsuarioUseCase(uow, passwordHasher, reloj);
      const actualizarUseCase = new ActualizarUsuarioUseCase(
        uow,
        revocationList,
        tokenService as TokenService,
        reloj,
        configService,
      );

      const creadoSinCorreo = await crearUseCase.execute({
        request: {
          documentType: 'DNI',
          documentNumber: '76543210',
          firstName: 'Carlos',
          lastName: 'SinCorreo',
          email: null,
          roles: ['LABORATORIO'],
        },
        actorUserId: 'admin-1',
        actorRoles: ['ADMINISTRADOR'],
        ipOrigin: '192.168.1.50',
      });

      await expect(
        actualizarUseCase.execute({
          userId: creadoSinCorreo.id,
          request: { status: 'ACTIVO' },
          actorUserId: 'admin-1',
          actorRoles: ['ADMINISTRADOR'],
          ipOrigin: '192.168.1.50',
        }),
      ).rejects.toSatisfy(
        (e: unknown) =>
          typeof e === 'object' &&
          e !== null &&
          'getStatus' in e &&
          (e as { getStatus: () => number }).getStatus() === 422,
      );

      expect(uow.usuarios.get(creadoSinCorreo.id)?.estado).toBe('INACTIVO');
      expect(uow.outbox).toHaveLength(0);
    });

    it('rechaza la creación si el documento ya se encuentra registrado (FR-028)', async () => {
      sembrarAdminActivo('admin-1', '72345678', 'rosa@antigua.com');
      const crearUseCase = new CrearUsuarioUseCase(uow, passwordHasher, reloj);

      await expect(
        crearUseCase.execute({
          request: {
            documentType: 'DNI',
            documentNumber: '72345678',
            firstName: 'Otra',
            lastName: 'Persona',
            roles: ['PACIENTE'],
          },
          actorUserId: 'admin-1',
          actorRoles: ['ADMINISTRADOR'],
          ipOrigin: '192.168.1.50',
        }),
      ).rejects.toSatisfy(
        (e: unknown) =>
          typeof e === 'object' &&
          e !== null &&
          'getStatus' in e &&
          (e as { getStatus: () => number }).getStatus() === 409,
      );

      expect(uow.auditoriaEventos).toHaveLength(0);
    });
  });

  describe('Protección Atómica y Concurrente del Último Administrador (FR-029)', () => {
    it('impide retirar el rol al último administrador activo y no genera auditoría de éxito', async () => {
      const adminUnico = sembrarAdminActivo('admin-master', '00000001', 'admin@hhrh.gob.pe');
      const useCase = new AsignarRolesUseCase(uow, reloj);

      await expect(
        useCase.execute({
          userId: adminUnico.id,
          roles: ['PACIENTE'],
          actorUserId: adminUnico.id,
          actorRoles: ['ADMINISTRADOR'],
          ipOrigin: '192.168.1.1',
        }),
      ).rejects.toThrow(
        'No se puede retirar el rol de administrador al último administrador activo',
      );

      expect(uow.rolesMap.get(adminUnico.id)).toEqual(['ADMINISTRADOR']);
      expect(uow.auditoriaEventos).toHaveLength(0);
    });

    it('concurrencia controlada: dos solicitudes simultáneas sobre los 2 únicos administradores activos aceptan exactamente una y rechazan la otra con 409', async () => {
      const admin1 = sembrarAdminActivo('admin-1', '00000001', 'a1@hhrh.gob.pe');
      const admin2 = sembrarAdminActivo('admin-2', '00000002', 'a2@hhrh.gob.pe');

      const asignarUseCase = new AsignarRolesUseCase(uow, reloj);
      const actualizarUseCase = new ActualizarUsuarioUseCase(
        uow,
        revocationList,
        tokenService as TokenService,
        reloj,
        configService,
      );

      // Ambas operaciones se lanzan al mismo tiempo: 1 quita rol a admin-1, 2 inactiva a admin-2
      const [r1, r2] = await Promise.allSettled([
        asignarUseCase.execute({
          userId: admin1.id,
          roles: ['AGENTE_ADMISION'],
          actorUserId: admin2.id,
          actorRoles: ['ADMINISTRADOR'],
          ipOrigin: '192.168.1.10',
        }),
        actualizarUseCase.execute({
          userId: admin2.id,
          request: { status: 'INACTIVO' },
          actorUserId: admin1.id,
          actorRoles: ['ADMINISTRADOR'],
          ipOrigin: '192.168.1.11',
        }),
      ]);

      const exitosas = [r1, r2].filter((r) => r.status === 'fulfilled');
      const rechazadas = [r1, r2].filter((r) => r.status === 'rejected');
      expect(exitosas).toHaveLength(1);
      expect(rechazadas).toHaveLength(1);
      expect(
        ((rechazadas[0] as PromiseRejectedResult).reason as { getStatus: () => number }).getStatus(),
      ).toBe(409);

      // Permanece exactamente 1 administrador activo y solo 1 evento de auditoría de éxito
      let adminsActivosRestantes = 0;
      for (const [uid, roles] of uow.rolesMap.entries()) {
        if (uow.usuarios.get(uid)?.puedeAutenticarse(ahora) && roles.includes('ADMINISTRADOR')) {
          adminsActivosRestantes += 1;
        }
      }
      expect(adminsActivosRestantes).toBe(1);
      expect(uow.auditoriaEventos).toHaveLength(1);
      expect(revocationList.revokeSession).not.toHaveBeenCalled();
    });

    it('invalida sesiones activas en BD y Redis al suspender una cuenta no-última y fija lockedUntil al bloquear', async () => {
      sembrarAdminActivo('admin-1', '00000001', 'a1@hhrh.gob.pe');
      const usuario = new Usuario({
        id: 'user-suspender',
        tipoDocumento: 'DNI',
        numeroDocumento: '44556677',
        nombres: 'Pedro',
        apellidos: 'Molina',
        email: 'pedro@hhrh.gob.pe',
        telefono: null,
        passwordHash: '$argon2id$v=19$m=65536,t=3,p=1$hash-60-chars-ok-pedro-molina-123456',
        estado: 'ACTIVO',
        intentosFallidos: 0,
        ultimoFalloEn: null,
        bloqueadoHasta: null,
        passwordCambiadoEn: ahora,
        ultimoAccesoEn: null,
        creadoEn: ahora,
        actualizadoEn: ahora,
        version: 1,
      });
      uow.usuarios.set(usuario.id, usuario);
      uow.rolesMap.set(usuario.id, ['PACIENTE']);
      uow.sesionesActivas.set(usuario.id, [{ id: 'sesion-1' }]);

      const useCase = new ActualizarUsuarioUseCase(
        uow,
        revocationList,
        tokenService as TokenService,
        reloj,
        configService,
      );

      const bloqueado = await useCase.execute({
        userId: usuario.id,
        request: { status: 'BLOQUEADO' },
        actorUserId: 'admin-1',
        actorRoles: ['ADMINISTRADOR'],
        ipOrigin: '192.168.1.1',
      });

      expect(bloqueado.status).toBe('BLOQUEADO');
      expect(bloqueado.lockedUntil).not.toBeNull();
      expect(revocationList.revokeSession).toHaveBeenCalledWith('sesion-1', 28800);
    });

    it('rechaza suspender o bloquear al último administrador activo sin revocar sus sesiones', async () => {
      const adminUnico = sembrarAdminActivo('admin-vital', '00000001', 'vital@hhrh.gob.pe');

      const useCase = new ActualizarUsuarioUseCase(
        uow,
        revocationList,
        tokenService as TokenService,
        reloj,
        configService,
      );

      await expect(
        useCase.execute({
          userId: adminUnico.id,
          request: { status: 'BLOQUEADO' },
          actorUserId: adminUnico.id,
          actorRoles: ['ADMINISTRADOR'],
          ipOrigin: '192.168.1.1',
        }),
      ).rejects.toThrow('No se puede suspender o desactivar al último administrador activo');

      expect(uow.usuarios.get(adminUnico.id)?.estado).toBe('ACTIVO');
      expect(revocationList.revokeSession).not.toHaveBeenCalled();
      expect(uow.auditoriaEventos).toHaveLength(0);
    });
  });
});
