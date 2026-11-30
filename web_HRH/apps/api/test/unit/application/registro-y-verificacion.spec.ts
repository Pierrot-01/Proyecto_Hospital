import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import {
  RegistrarPacienteVentanillaUseCase,
  generarClaveTemporal,
} from '../../../src/modules/identity/application/use-cases/registrar-paciente-ventanilla.usecase';
import { AutorregistrarPacienteUseCase } from '../../../src/modules/identity/application/use-cases/autorregistrar-paciente.usecase';
import { VerificacionIdentidadUseCase } from '../../../src/modules/identity/application/use-cases/verificacion-identidad.usecase';
import { IdentidadVerificadaGuard } from '../../../src/modules/identity/presentation/guards/identidad-verificada.guard';
import { Usuario } from '../../../src/modules/identity/domain/entities/usuario';
import type { RolCode } from '../../../src/modules/identity/domain/entities/rol';
import type {
  DatosRegistro,
  RegistroRepository,
  SolicitudVerificacion,
} from '../../../src/modules/identity/application/ports/registro.repository';
import type {
  IdentityTransaction,
  IdentityUnitOfWork,
} from '../../../src/modules/identity/application/ports/identity-unit-of-work.port';
import type { EvidenceStorage } from '../../../src/modules/identity/application/ports/evidence-storage.port';
import type { Env } from '../../../src/shared/config/env.schema';
import { AppException } from '../../../src/shared/http/app.exception';

const AHORA = new Date('2026-11-29T15:00:00.000Z');
const AGENTE = 'agente-admision-1';

class RegistroEnMemoria implements RegistroRepository {
  registros = new Map<string, DatosRegistro & { verificadoPor: string | null }>();
  fichas = new Map<string, { id: string; userId: string | null; tipo: string; numero: string }>();
  solicitudes = new Map<string, SolicitudVerificacion>();

  findRegistro(userId: string) {
    return Promise.resolve(this.registros.get(userId) ?? null);
  }
  guardarRegistro(d: Parameters<RegistroRepository['guardarRegistro']>[0]) {
    this.registros.set(d.userId, {
      userId: d.userId,
      nivel: d.nivel,
      origen: d.origen,
      debeCambiarPassword: d.debeCambiarPassword,
      claveTemporalVenceEn: d.claveTemporalVenceEn,
      verificadoPor: d.verificadoPor,
    });
    return Promise.resolve();
  }
  elevarANivel2(userId: string, verificadoPor: string) {
    const r = this.registros.get(userId);
    if (r) this.registros.set(userId, { ...r, nivel: 'N2', verificadoPor });
    return Promise.resolve();
  }
  marcarPasswordCambiada(userId: string) {
    const r = this.registros.get(userId);
    if (r) this.registros.set(userId, { ...r, debeCambiarPassword: false, claveTemporalVenceEn: null });
    return Promise.resolve();
  }
  findFichaPorDocumento(tipo: string, numero: string) {
    const f = [...this.fichas.values()].find((x) => x.tipo === tipo && x.numero === numero);
    return Promise.resolve(f ? { id: f.id, userId: f.userId } : null);
  }
  crearFicha(d: Parameters<RegistroRepository['crearFicha']>[0]) {
    this.fichas.set(d.id, { id: d.id, userId: d.userId, tipo: d.tipo, numero: d.numero });
    return Promise.resolve();
  }
  vincularFicha(patientId: string, userId: string) {
    const f = this.fichas.get(patientId);
    if (f && !f.userId) f.userId = userId;
    return Promise.resolve();
  }
  crearSolicitud(d: Parameters<RegistroRepository['crearSolicitud']>[0]) {
    this.solicitudes.set(d.id, {
      id: d.id,
      userId: d.userId,
      estado: 'PENDIENTE',
      claveAnverso: d.claveAnverso,
      claveReverso: d.claveReverso,
      claveSelfie: d.claveSelfie,
      motivoRechazo: null,
      revisadoPor: null,
      revisadoEn: null,
      creadoEn: d.ahora,
    });
    return Promise.resolve();
  }
  findSolicitudPendiente(userId: string) {
    return Promise.resolve(
      [...this.solicitudes.values()].find((s) => s.userId === userId && s.estado === 'PENDIENTE') ?? null,
    );
  }
  findUltimaSolicitud(userId: string) {
    const todas = [...this.solicitudes.values()].filter((s) => s.userId === userId);
    return Promise.resolve(todas.at(-1) ?? null);
  }
  findSolicitudParaActualizar(id: string) {
    return Promise.resolve(this.solicitudes.get(id) ?? null);
  }
  findSolicitud(id: string) {
    return Promise.resolve(this.solicitudes.get(id) ?? null);
  }
  listarPendientes() {
    return Promise.resolve([]);
  }
  resolverSolicitud(d: Parameters<RegistroRepository['resolverSolicitud']>[0]) {
    const s = this.solicitudes.get(d.id);
    if (s) this.solicitudes.set(d.id, { ...s, estado: d.estado, motivoRechazo: d.motivo, revisadoPor: d.revisadoPor, revisadoEn: d.ahora });
    return Promise.resolve();
  }
}

function escenario() {
  const usuarios = new Map<string, Usuario>();
  const roles = new Map<string, RolCode[]>();
  const registro = new RegistroEnMemoria();
  const outbox: { tipo: string; payload: Record<string, unknown> }[] = [];
  const auditoria: string[] = [];

  const tx = {
    usuarios: {
      findByDocument: (t: string, n: string) =>
        Promise.resolve([...usuarios.values()].find((u) => u.tipoDocumento === t && u.numeroDocumento === n) ?? null),
      findByEmail: (e: string) => Promise.resolve([...usuarios.values()].find((u) => u.email === e) ?? null),
      findRoles: (id: string) => Promise.resolve(roles.get(id) ?? []),
      create: (u: Usuario) => {
        usuarios.set(u.id, u);
        return Promise.resolve();
      },
      save: (u: Usuario) => {
        usuarios.set(u.id, u);
        return Promise.resolve();
      },
    },
    roles: {
      assignRoles: (id: string, r: readonly RolCode[]) => {
        roles.set(id, [...r]);
        return Promise.resolve();
      },
    },
    registro,
    tokensReset: { create: vi.fn().mockResolvedValue(undefined) },
    outbox: {
      enqueue: (tipo: string, payload: Record<string, unknown>) => {
        outbox.push({ tipo, payload });
        return Promise.resolve();
      },
    },
    auditoria: {
      append: (e: { tipoEvento: string }) => {
        auditoria.push(e.tipoEvento);
        return Promise.resolve();
      },
    },
  } as unknown as IdentityTransaction;

  const uow: IdentityUnitOfWork = { execute: (op) => op(tx) };
  const hasher = { hash: (v: string) => Promise.resolve(`hash:${v}`), verify: vi.fn() };
  const reloj = { ahora: () => AHORA };
  const config = { get: vi.fn().mockReturnValue(30) } as unknown as ConfigService<Env, true>;
  const tokens = { hashRefresh: (t: string) => `h:${t}` };
  const storage = {
    putObject: vi.fn().mockResolvedValue(undefined),
    presignGet: vi.fn().mockResolvedValue('https://almacen.test/firmada'),
  } as unknown as EvidenceStorage;

  return {
    usuarios,
    roles,
    registro,
    outbox,
    auditoria,
    storage,
    ventanilla: new RegistrarPacienteVentanillaUseCase(uow, hasher as never, reloj as never),
    autorregistro: (valido = true) =>
      new AutorregistrarPacienteUseCase(
        uow,
        hasher as never,
        tokens as never,
        { verificar: () => Promise.resolve(valido) },
        reloj as never,
        config,
      ),
    verificacion: new VerificacionIdentidadUseCase(uow, registro, storage, tx.auditoria, reloj as never),
  };
}

const actorAgente = { actorUserId: AGENTE, actorRoles: ['AGENTE_ADMISION'], ipOrigin: '127.0.0.1', userAgent: null };
const pedidoVentanilla = {
  documentType: 'DNI' as const,
  documentNumber: '71234567',
  firstName: 'Rosa',
  lastName: 'Huamán Quispe',
  birthDate: '1990-05-12',
};
const pedidoWeb = { ...pedidoVentanilla, documentIssueDate: '2020-03-01', email: 'rosa@correo.test' };
const imagen = { contenido: Buffer.from([0xff, 0xd8, 0xff]), mimeType: 'image/jpeg' as const };
const fotos = { anverso: imagen, reverso: imagen, selfie: imagen };

describe('generarClaveTemporal', () => {
  it('genera claves de 14 caracteres legibles y distintas', () => {
    const a = generarClaveTemporal();
    expect(a).toMatch(/^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$/);
    expect(generarClaveTemporal()).not.toBe(a);
  });
});

describe('Registro en ventanilla (HU-R1)', () => {
  it('crea una cuenta PACIENTE activa, verificada (N2), con clave temporal y ficha', async () => {
    const e = escenario();
    const r = await e.ventanilla.execute({ request: pedidoVentanilla, ...actorAgente });

    expect(r.alreadyRegistered).toBe(false);
    expect(r.accessLevel).toBe('N2');
    expect(r.temporaryPassword).toHaveLength(14);
    const usuario = e.usuarios.get(r.userId)!;
    expect(usuario.estado).toBe('ACTIVO');
    expect(usuario.passwordHash).toBe(`hash:${r.temporaryPassword}`);
    expect(e.roles.get(r.userId)).toEqual(['PACIENTE']);
    expect(e.registro.registros.get(r.userId)).toMatchObject({ nivel: 'N2', debeCambiarPassword: true });
    expect(e.registro.fichas.get(r.patientId)?.userId).toBe(r.userId);
    expect(e.auditoria).toContain('PATIENT_REGISTERED');
  });

  it('no permite registrar un documento que pertenece al personal', async () => {
    const e = escenario();
    const r = await e.ventanilla.execute({ request: pedidoVentanilla, ...actorAgente });
    e.roles.set(r.userId, ['MEDICO']);

    const error = await e.ventanilla.execute({ request: pedidoVentanilla, ...actorAgente }).catch((x: unknown) => x);
    expect((error as AppException).getStatus()).toBe(409);
  });

  it('eleva a N2 una cuenta web existente sin emitir clave', async () => {
    const e = escenario();
    await e.autorregistro().execute({ request: pedidoWeb, ipOrigin: '1.1.1.1', userAgent: null });
    const r = await e.ventanilla.execute({ request: pedidoVentanilla, ...actorAgente });

    expect(r.alreadyRegistered).toBe(true);
    expect(r.temporaryPassword).toBeNull();
    expect(e.registro.registros.get(r.userId)?.nivel).toBe('N2');
  });
});

describe('Autorregistro web (HU-R3)', () => {
  it('crea una cuenta N1 sin contraseña usable y envía el enlace por correo', async () => {
    const e = escenario();
    await e.autorregistro().execute({ request: pedidoWeb, ipOrigin: '1.1.1.1', userAgent: null });

    const usuario = [...e.usuarios.values()][0]!;
    expect(e.registro.registros.get(usuario.id)).toMatchObject({ nivel: 'N1', origen: 'WEB' });
    expect(e.roles.get(usuario.id)).toEqual(['PACIENTE']);
    expect(e.outbox.map((o) => o.tipo)).toEqual(['PASSWORD_RESET_REQUESTED']);
    expect(e.outbox[0]?.payload.email).toBe('rosa@correo.test');
  });

  it('rechaza un documento que el validador no reconoce', async () => {
    const e = escenario();
    const error = await e
      .autorregistro(false)
      .execute({ request: pedidoWeb, ipOrigin: '1.1.1.1', userAgent: null })
      .catch((x: unknown) => x);
    expect((error as AppException).getStatus()).toBe(422);
    expect(e.usuarios.size).toBe(0);
  });

  it('no revela ni duplica un documento que ya tiene cuenta', async () => {
    const e = escenario();
    await e.autorregistro().execute({ request: pedidoWeb, ipOrigin: '1.1.1.1', userAgent: null });
    await expect(
      e.autorregistro().execute({ request: pedidoWeb, ipOrigin: '1.1.1.1', userAgent: null }),
    ).resolves.toBeUndefined();
    expect(e.usuarios.size).toBe(1);
    expect(e.outbox).toHaveLength(1);
  });
});

describe('Verificación de identidad (HU-R4 y HU-R5)', () => {
  async function pacienteWeb() {
    const e = escenario();
    await e.autorregistro().execute({ request: pedidoWeb, ipOrigin: '1.1.1.1', userAgent: null });
    const userId = [...e.usuarios.keys()][0]!;
    const actor = { userId, roles: ['PACIENTE'], ipOrigin: '1.1.1.1', userAgent: null };
    return { e, userId, actor };
  }

  it('un paciente N1 envía su solicitud y queda pendiente', async () => {
    const { e, actor } = await pacienteWeb();
    const estado = await e.verificacion.solicitar(actor, fotos);
    expect(estado.accessLevel).toBe('N1');
    expect(estado.request?.status).toBe('PENDIENTE');
    expect(e.storage.putObject).toHaveBeenCalledTimes(3);
  });

  it('no permite dos solicitudes pendientes', async () => {
    const { e, actor } = await pacienteWeb();
    await e.verificacion.solicitar(actor, fotos);
    const error = await e.verificacion.solicitar(actor, fotos).catch((x: unknown) => x);
    expect((error as AppException).getStatus()).toBe(409);
  });

  it('aprobar eleva la cuenta a N2', async () => {
    const { e, userId, actor } = await pacienteWeb();
    const { request } = await e.verificacion.solicitar(actor, fotos);
    await e.verificacion.aprobar(request!.id, { ...actor, userId: AGENTE, roles: ['AGENTE_ADMISION'] });

    expect(e.registro.registros.get(userId)?.nivel).toBe('N2');
    expect(e.auditoria).toContain('IDENTITY_VERIFICATION_APPROVED');
  });

  it('rechazar mantiene N1 y guarda el motivo', async () => {
    const { e, userId, actor } = await pacienteWeb();
    const { request } = await e.verificacion.solicitar(actor, fotos);
    await e.verificacion.rechazar(request!.id, 'La selfie no permite ver el rostro', {
      ...actor,
      userId: AGENTE,
      roles: ['AGENTE_ADMISION'],
    });

    expect(e.registro.registros.get(userId)?.nivel).toBe('N1');
    const estado = await e.verificacion.miEstado(userId);
    expect(estado.request?.rejectionReason).toBe('La selfie no permite ver el rostro');
  });

  it('nadie puede resolver su propia solicitud', async () => {
    const { e, actor } = await pacienteWeb();
    const { request } = await e.verificacion.solicitar(actor, fotos);
    const error = await e.verificacion.aprobar(request!.id, actor).catch((x: unknown) => x);
    expect((error as AppException).getStatus()).toBe(403);
  });

  it('una cuenta ya verificada no puede solicitar otra verificación', async () => {
    const e = escenario();
    const r = await e.ventanilla.execute({ request: pedidoVentanilla, ...actorAgente });
    const error = await e.verificacion
      .solicitar({ userId: r.userId, roles: ['PACIENTE'], ipOrigin: '1.1.1.1', userAgent: null }, fotos)
      .catch((x: unknown) => x);
    expect((error as AppException).getStatus()).toBe(409);
  });
});

describe('IdentidadVerificadaGuard', () => {
  function contexto(user: { id: string; roles: string[] }): ExecutionContext {
    return { switchToHttp: () => ({ getRequest: () => ({ user }) }) } as unknown as ExecutionContext;
  }

  it('bloquea los resultados a un paciente N1', async () => {
    const registro = new RegistroEnMemoria();
    registro.registros.set('p1', {
      userId: 'p1', nivel: 'N1', origen: 'WEB', debeCambiarPassword: false, claveTemporalVenceEn: null, verificadoPor: null,
    });
    const guard = new IdentidadVerificadaGuard(registro);
    const error = await guard.canActivate(contexto({ id: 'p1', roles: ['PACIENTE'] })).catch((x: unknown) => x);
    expect((error as AppException).getStatus()).toBe(403);
  });

  it('permite a pacientes N2, cuentas antiguas sin registro y al personal', async () => {
    const registro = new RegistroEnMemoria();
    registro.registros.set('p2', {
      userId: 'p2', nivel: 'N2', origen: 'VENTANILLA', debeCambiarPassword: false, claveTemporalVenceEn: null, verificadoPor: AGENTE,
    });
    const guard = new IdentidadVerificadaGuard(registro);
    await expect(guard.canActivate(contexto({ id: 'p2', roles: ['PACIENTE'] }))).resolves.toBe(true);
    await expect(guard.canActivate(contexto({ id: 'antiguo', roles: ['PACIENTE'] }))).resolves.toBe(true);
    await expect(guard.canActivate(contexto({ id: 'm1', roles: ['MEDICO'] }))).resolves.toBe(true);
  });
});
