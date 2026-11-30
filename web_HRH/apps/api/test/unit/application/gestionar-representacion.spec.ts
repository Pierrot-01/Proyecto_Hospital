import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../../src/shared/config/env.schema';
import { AppException, ERRORES } from '../../../src/shared/http/app.exception';
import type {
  AuditoriaServicePort,
  EntradaEventoAuditoria,
} from '../../../src/modules/identity/application/ports/auditoria.service.port';
import type {
  IdentityTransaction,
  IdentityUnitOfWork,
  TransactionalRepresentacionRepository,
  TransactionalUsuarioRepository,
} from '../../../src/modules/identity/application/ports/identity-unit-of-work.port';
import type {
  DatosPacienteRepresentacion,
  PacientePort,
} from '../../../src/modules/identity/application/ports/paciente.port';
import type { Reloj } from '../../../src/modules/identity/application/ports/reloj.port';
import type { FiltroRepresentacion } from '../../../src/modules/identity/application/ports/representacion.repository';
import type { RevocationList } from '../../../src/modules/identity/application/ports/revocation-list.port';
import type {
  ResultadoFiliacion,
  ValidadorFiliacionPort,
} from '../../../src/modules/identity/application/ports/validador-filiacion.port';
import { GestionarRepresentacionUseCase } from '../../../src/modules/identity/application/use-cases/gestionar-representacion.usecase';
import { Representacion } from '../../../src/modules/identity/domain/entities/representacion';
import { ValidadorFiliacionAdapter } from '../../../src/modules/identity/infrastructure/services/validador-filiacion.adapter';

class RepositorioRepresentacionEnMemoria implements TransactionalRepresentacionRepository {
  readonly items: Map<string, Representacion> = new Map();

  async create(rep: Representacion): Promise<void> {
    this.items.set(rep.id, rep);
  }

  async findById(id: string): Promise<Representacion | null> {
    return this.items.get(id) ?? null;
  }

  async findByIdForUpdate(id: string): Promise<Representacion | null> {
    return this.items.get(id) ?? null;
  }

  async findActive(
    pacienteId: string,
    representanteUsuarioId: string,
  ): Promise<Representacion | null> {
    for (const rep of this.items.values()) {
      if (
        rep.pacienteId === pacienteId &&
        rep.representanteUsuarioId === representanteUsuarioId &&
        rep.estado === 'ACTIVA'
      ) {
        return rep;
      }
    }
    return null;
  }

  async update(rep: Representacion): Promise<void> {
    this.items.set(rep.id, rep);
  }

  async list(
    _filtro?: FiltroRepresentacion,
  ): Promise<{ items: Representacion[]; total: number }> {
    void _filtro;
    const list = [...this.items.values()];
    return { items: list, total: list.length };
  }

  async expireDue(_ahora?: Date): Promise<Representacion[]> {
    void _ahora;
    return [];
  }

  async addScopes(): Promise<void> {}
  async listScopes(id: string) {
    return this.items.get(id)?.alcances ?? [];
  }
  async hasEvidence(id: string): Promise<boolean> {
    const rep = this.items.get(id);
    return Boolean(rep?.referenciaVerificacion && rep.referenciaVerificacion.trim().length > 0);
  }
}

class PacientePortEnMemoria implements PacientePort {
  private readonly pacientes: Map<string, DatosPacienteRepresentacion> = new Map();

  registrar(paciente: DatosPacienteRepresentacion) {
    this.pacientes.set(paciente.id, paciente);
  }

  async findById(id: string): Promise<DatosPacienteRepresentacion | null> {
    return this.pacientes.get(id) ?? null;
  }

  async findByUserId(userId: string): Promise<DatosPacienteRepresentacion | null> {
    for (const p of this.pacientes.values()) {
      if (p.userId === userId) return p;
    }
    return null;
  }

  async findByDocumentNumber(documentNumber: string): Promise<DatosPacienteRepresentacion | null> {
    for (const p of this.pacientes.values()) {
      if (p.documentNumber === documentNumber) return p;
    }
    return null;
  }
}

/**
 * Doble explícito de simulación académica acotado estrictamente a pruebas unitarias (esSimulacion = true).
 * Jamás atribuye resultados a RENIEC ni actas reales.
 */
class SimuladorFiliacionEntornoPrueba implements ValidadorFiliacionPort {
  filiacionesSimuladas: Set<string> = new Set();

  async verificarFiliacion(
    representanteUsuarioId: string,
    pacienteId: string,
  ): Promise<ResultadoFiliacion> {
    const clave = `${representanteUsuarioId}:${pacienteId}`;
    if (this.filiacionesSimuladas.has(clave)) {
      return {
        filiacionAcreditada: true,
        esSimulacion: true,
        estado: 'CONFIRMADA',
        fuente: 'SIMULADOR_ACADEMICO_PRUEBA',
        referencia: `SIM-FILIACION-${pacienteId}`,
        detalle: 'Simulación controlada exclusiva de entorno de pruebas.',
      };
    }
    return {
      filiacionAcreditada: false,
      esSimulacion: true,
      estado: 'IDENTIDAD_SIN_FILIACION',
      fuente: 'SIMULADOR_ACADEMICO_PRUEBA',
      referencia: null,
      detalle: 'Sin vínculo simulado registrado; requiere revisión de Admisión.',
    };
  }
}

class RelojFijo implements Reloj {
  constructor(private readonly fecha: Date) {}
  ahora(): Date {
    return this.fecha;
  }
}

describe('GestionarRepresentacionUseCase y ValidadorFiliacionAdapter (US3 - Hallazgos C y D)', () => {
  const ahora = new Date('2026-11-26T12:00:00Z');
  const pacientes = new PacientePortEnMemoria();
  const simulador = new SimuladorFiliacionEntornoPrueba();
  const reloj = new RelojFijo(ahora);

  let repo: RepositorioRepresentacionEnMemoria;
  let eventosTx: EntradaEventoAuditoria[];
  let eventosDenegados: EntradaEventoAuditoria[];
  let revocationList: RevocationList;
  let auditService: AuditoriaServicePort;
  let uow: IdentityUnitOfWork;
  let nodeEnvSimulado: 'test' | 'production';
  let configService: ConfigService<Env, true>;
  let useCase: GestionarRepresentacionUseCase;

  pacientes.registrar({
    id: 'paciente-titular-adulto',
    userId: 'usuario-titular-adulto',
    documentType: 'DNI',
    documentNumber: '11112222',
    firstName: 'Juan',
    lastName: 'Pérez',
    birthDate: new Date('1990-05-15'),
    legalGuardianUserId: null,
  });

  pacientes.registrar({
    id: 'paciente-menor-1',
    userId: null,
    documentType: 'DNI',
    documentNumber: '88887777',
    firstName: 'Mateo',
    lastName: 'Pérez',
    birthDate: new Date('2020-03-10'),
    legalGuardianUserId: 'padre-usuario-1',
  });

  pacientes.registrar({
    id: 'paciente-menor-2',
    userId: null,
    documentType: 'DNI',
    documentNumber: '55554444',
    firstName: 'Sofia',
    lastName: 'Gómez',
    birthDate: new Date('2018-09-20'),
    legalGuardianUserId: null,
  });

  simulador.filiacionesSimuladas.add('padre-usuario-1:paciente-menor-1');

  beforeEach(() => {
    nodeEnvSimulado = 'test';
    repo = new RepositorioRepresentacionEnMemoria();
    eventosTx = [];
    eventosDenegados = [];
    revocationList = {
      revokeSession: vi.fn().mockResolvedValue(undefined),
      revokeRepresentation: vi.fn().mockResolvedValue(undefined),
      isSessionRevoked: vi.fn().mockResolvedValue(false),
      isRepresentationRevoked: vi.fn().mockResolvedValue(false),
    };
    auditService = {
      append: vi.fn(async (ev: EntradaEventoAuditoria) => {
        eventosDenegados.push(ev);
      }),
    };
    configService = {
      get: vi.fn((key: string) => {
        if (key === 'NODE_ENV') return nodeEnvSimulado;
        if (key === 'SESSION_ABSOLUTE_TTL_SECONDS') return 28800;
        return undefined;
      }),
    } as unknown as ConfigService<Env, true>;

    uow = {
      async execute<T>(op: (tx: IdentityTransaction) => Promise<T>): Promise<T> {
        const snap = new Map(repo.items);
        const snapAudit = [...eventosTx];
        try {
          return await op({
            lockActiveAdmins: async () => [],
            usuarios: {} as TransactionalUsuarioRepository,
            roles: {} as never,
            sesiones: {} as never,
            tokensReset: {} as never,
            representaciones: repo,
            registro: {} as never,
            outbox: { enqueue: async () => undefined },
            auditoria: {
              append: async (ev) => {
                eventosTx.push(ev);
              },
            },
          });
        } catch (err) {
          repo.items.clear();
          for (const [k, v] of snap.entries()) repo.items.set(k, v);
          eventosTx = snapAudit;
          throw err;
        }
      },
    };

    useCase = new GestionarRepresentacionUseCase(
      uow,
      pacientes,
      simulador,
      revocationList,
      auditService,
      reloj,
      configService,
    );
  });

  it('permite que el titular adulto otorgue representación voluntaria, registra origen/referencia y audita', async () => {
    const rep = await useCase.otorgar({
      pacienteId: 'paciente-titular-adulto',
      representanteUsuarioId: 'apoderado-amigo-999',
      solicitadoPor: 'usuario-titular-adulto',
      alcances: ['CITAS', 'RESULTADOS'],
      startsAt: ahora,
      endsAt: new Date('2027-05-01T12:00:00Z'),
    });

    expect(rep.estado).toBe('ACTIVA');
    expect(rep.origenVerificacion).toBe('TITULAR_AUTENTICADO');
    expect(rep.referenciaVerificacion).toBe('OTORGAMIENTO_DIRECTO_TITULAR');
    expect(rep.estaVigente(ahora)).toBe(true);
    expect(eventosTx).toHaveLength(1);
    expect(eventosTx[0]?.tipoEvento).toBe('REPRESENTATION_APPROVED');
  });

  it('rechaza auto-representación (el representante no puede ser el mismo usuario titular)', async () => {
    await expect(
      useCase.otorgar({
        pacienteId: 'paciente-titular-adulto',
        representanteUsuarioId: 'usuario-titular-adulto',
        solicitadoPor: 'usuario-titular-adulto',
      }),
    ).rejects.toMatchObject({ code: ERRORES.VALIDATION_ERROR });
  });

  it('activa en entorno de prueba cuando el simulador explícito confirma filiación, pero bloquea simulaciones en producción derivando a PENDIENTE', async () => {
    const repTest = await useCase.otorgar({
      pacienteId: 'paciente-menor-1',
      representanteUsuarioId: 'padre-usuario-1',
      solicitadoPor: 'padre-usuario-1',
      alcances: ['CITAS'],
      startsAt: ahora,
      endsAt: new Date('2027-11-01T12:00:00Z'),
    });

    expect(repTest.estado).toBe('ACTIVA');
    expect(repTest.origenVerificacion).toBe('SIMULADOR_ACADEMICO_PRUEBA');
    expect(repTest.referenciaVerificacion).toBe('SIM-FILIACION-paciente-menor-1');

    // En producción, ningún resultado marcado como simulación puede otorgar permisos reales
    repo.items.clear();
    nodeEnvSimulado = 'production';
    const repProd = await useCase.otorgar({
      pacienteId: 'paciente-menor-1',
      representanteUsuarioId: 'padre-usuario-1',
      solicitadoPor: 'padre-usuario-1',
      alcances: ['CITAS'],
      startsAt: ahora,
      endsAt: new Date('2027-11-01T12:00:00Z'),
    });

    expect(repProd.estado).toBe('PENDIENTE');
    expect(repProd.otorgadoPor).toBeNull();
    expect(repProd.estaVigente(ahora)).toBe(false);
  });

  it('ValidadorFiliacionAdapter real no atribuye consultas a RENIEC ni inventa actas y deriva a PENDIENTE incluso si existe legalGuardianUserId interno', async () => {
    const adaptadorReal = new ValidadorFiliacionAdapter(pacientes);
    const resultado = await adaptadorReal.verificarFiliacion('padre-usuario-1', 'paciente-menor-1');

    expect(resultado.filiacionAcreditada).toBe(false);
    expect(resultado.esSimulacion).toBe(false);
    expect(resultado.estado).toBe('SERVICIO_NO_DISPONIBLE');
    expect(resultado.fuente).toBe('FICHA_INTERNA_SIN_VERIFICACION_EXTERNA');
    expect(resultado.fuente).not.toMatch(/RENIEC|PADRON|REGISTRO_CIVIL/i);
    expect(resultado.referencia).toBeNull();

    const ucConAdaptadorReal = new GestionarRepresentacionUseCase(
      uow,
      pacientes,
      adaptadorReal,
      revocationList,
      auditService,
      reloj,
      configService,
    );

    const rep = await ucConAdaptadorReal.otorgar({
      pacienteId: 'paciente-menor-1',
      representanteUsuarioId: 'padre-usuario-1',
      solicitadoPor: 'padre-usuario-1',
      alcances: ['CITAS', 'RESULTADOS'],
    });

    expect(rep.estado).toBe('PENDIENTE');
    expect(rep.origenVerificacion).toBe('FICHA_INTERNA_SIN_VERIFICACION_EXTERNA');
    expect(rep.referenciaVerificacion).toBeNull();
  });

  it('no permite aprobación directa desde Admisión en otorgar(): nace en PENDIENTE y exige aprobar() con constanciaReferencia persistida', async () => {
    const repRegistradaPorAdmision = await useCase.otorgar({
      pacienteId: 'paciente-menor-2',
      representanteUsuarioId: 'tutor-aprobable-3',
      solicitadoPor: 'agente-admision-10',
      actorRoles: ['AGENTE_ADMISION'],
      alcances: ['CITAS'],
      startsAt: ahora,
      endsAt: new Date('2027-05-01T12:00:00Z'),
    });

    expect(repRegistradaPorAdmision.estado).toBe('PENDIENTE');
    expect(repRegistradaPorAdmision.otorgadoPor).toBeNull();
    expect(repRegistradaPorAdmision.referenciaVerificacion).toBeNull();

    // Sin constancia válida debe fallar y conservarse PENDIENTE
    await expect(
      useCase.aprobar({
        representacionId: repRegistradaPorAdmision.id,
        aprobadoPor: 'agente-admision-10',
        constanciaReferencia: '   ',
        startsAt: ahora,
        endsAt: new Date('2027-05-01T12:00:00Z'),
      }),
    ).rejects.toSatisfy((e: unknown) => e instanceof AppException && e.getStatus() === 422);
    expect((await repo.findById(repRegistradaPorAdmision.id))?.estado).toBe('PENDIENTE');

    // Con constancia válida persiste y recupera constanciaReferencia, otorgadoPor y auditoría
    const aprobada = await useCase.aprobar({
      representacionId: repRegistradaPorAdmision.id,
      aprobadoPor: 'agente-admision-10',
      constanciaReferencia: 'PARTIDA-NACIMIENTO-REG-2026',
      startsAt: ahora,
      endsAt: new Date('2027-05-01T12:00:00Z'),
    });

    const recuperada = await repo.findById(repRegistradaPorAdmision.id);
    expect(aprobada.estado).toBe('ACTIVA');
    expect(recuperada?.referenciaVerificacion).toBe('PARTIDA-NACIMIENTO-REG-2026');
    expect(recuperada?.origenVerificacion).toBe('ADMISION_PRESENCIAL');
    expect(recuperada?.otorgadoPor).toBe('agente-admision-10');
    expect(await repo.hasEvidence(aprobada.id)).toBe(true);
    expect(eventosTx).toContainEqual(
      expect.objectContaining({
        tipoEvento: 'REPRESENTATION_APPROVED',
        actorUsuarioId: 'agente-admision-10',
      }),
    );
  });

  it('impide auto-aprobación por el propio agente de admisión y audita ACCESS_DENIED', async () => {
    const rep = await useCase.otorgar({
      pacienteId: 'paciente-menor-2',
      representanteUsuarioId: 'agente-pillo-99',
      solicitadoPor: 'agente-pillo-99',
    });

    await expect(
      useCase.aprobar({
        representacionId: rep.id,
        aprobadoPor: 'agente-pillo-99',
        constanciaReferencia: 'CONSTANCIA-FALSA',
        startsAt: ahora,
        endsAt: new Date('2027-05-01T12:00:00Z'),
      }),
    ).rejects.toThrow('no puede aprobar su propia representación');

    expect(eventosDenegados).toContainEqual(
      expect.objectContaining({ tipoEvento: 'ACCESS_DENIED', resultado: 'DENIED' }),
    );
  });

  it('permite a Admisión rechazar una solicitud PENDIENTE registrando rechazadoPor sin contaminar revocadoPor', async () => {
    const rep = await useCase.otorgar({
      pacienteId: 'paciente-menor-2',
      representanteUsuarioId: 'tutor-rechazable-4',
      solicitadoPor: 'tutor-rechazable-4',
    });

    const rechazada = await useCase.rechazar({
      representacionId: rep.id,
      rechazadoPor: 'agente-admision-10',
      motivo: 'Documento de patria potestad ilegible o no coincidente.',
    });

    expect(rechazada.estado).toBe('RECHAZADA');
    expect(rechazada.motivoRechazo).toContain('patria potestad');
    expect(rechazada.rechazadoPor).toBe('agente-admision-10');
    expect(rechazada.revocadoPor).toBeNull();
    expect(rechazada.revocadaEn).toBeNull();
    expect(eventosTx).toContainEqual(
      expect.objectContaining({ tipoEvento: 'REPRESENTATION_REJECTED' }),
    );
  });

  it('rechaza otorgamientos sin facultad, delegación en cadena y revocación por intruso registrando ACCESS_DENIED', async () => {
    // 1. Persona sin facultad sobre adulto
    await expect(
      useCase.otorgar({
        pacienteId: 'paciente-titular-adulto',
        representanteUsuarioId: 'intruso-1',
        solicitadoPor: 'intruso-1',
        startsAt: ahora,
        endsAt: new Date('2027-05-01T12:00:00Z'),
      }),
    ).rejects.toBeInstanceOf(AppException);

    // 2. Revocación por intruso sobre vínculo activo
    const rep = await useCase.otorgar({
      pacienteId: 'paciente-menor-1',
      representanteUsuarioId: 'padre-usuario-1',
      solicitadoPor: 'padre-usuario-1',
      startsAt: ahora,
      endsAt: new Date('2027-05-01T12:00:00Z'),
    });

    await expect(
      useCase.revocar({
        representacionId: rep.id,
        revocadoPor: 'hacker-intruso-999',
      }),
    ).rejects.toMatchObject({ code: ERRORES.FORBIDDEN_SCOPE });

    expect(eventosDenegados.length).toBeGreaterThanOrEqual(2);

    // 3. Revocación legítima publica en Redis y audita REPRESENTATION_REVOKED
    const revocada = await useCase.revocar({
      representacionId: rep.id,
      revocadoPor: 'padre-usuario-1',
      motivo: 'Finalización voluntaria',
    });
    expect(revocada.estado).toBe('REVOCADA');
    expect(revocationList.revokeRepresentation).toHaveBeenCalledWith(rep.id, 28800);
  });

  it('no activa al titular sin un intervalo autorizado explícito', async () => {
    await expect(
      useCase.otorgar({
        pacienteId: 'paciente-titular-adulto',
        representanteUsuarioId: 'tercero',
        solicitadoPor: 'usuario-titular-adulto',
      }),
    ).rejects.toThrow('vigencia autorizada');
  });
});
