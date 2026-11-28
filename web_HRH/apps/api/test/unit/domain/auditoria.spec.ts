import { describe, expect, it } from 'vitest';
import { EventoAuditoria } from '../../../src/modules/identity/domain/entities/evento-auditoria';
import { CadenaAuditoria } from '../../../src/modules/identity/domain/services/cadena-auditoria';
import { ConsultarAuditoriaUseCase } from '../../../src/modules/identity/application/use-cases/consultar-auditoria.usecase';
import type {
  AuditoriaRepository,
  FiltroAuditoria,
} from '../../../src/modules/identity/application/ports/auditoria.repository';

class RepositorioAuditoriaMock implements AuditoriaRepository {
  public eventos: EventoAuditoria[] = [];

  async append(evento: EventoAuditoria): Promise<void> {
    this.eventos.push(evento);
  }

  async lastHash(): Promise<string | null> {
    if (this.eventos.length === 0) return null;
    return this.eventos[this.eventos.length - 1]!.hash;
  }

  async findVisible(filtro: FiltroAuditoria): Promise<{ items: EventoAuditoria[]; total: number }> {
    let items = [...this.eventos];
    if (filtro.resultado) {
      items = items.filter((ev) => ev.resultado === filtro.resultado);
    }
    return { items, total: items.length };
  }

  async findVisibleById(): Promise<EventoAuditoria | null> {
    return null;
  }

  async listAll(): Promise<EventoAuditoria[]> {
    return this.eventos;
  }
}

describe('Auditoría Inmutable (US4)', () => {
  const cadena = new CadenaAuditoria();

  it('calcula hashes SHA-256 deterministas para un mismo evento y prevHash', () => {
    const ocurridoEn = new Date('2026-11-11T12:00:00Z');
    const payload = {
      tipoEvento: 'LOGIN_SUCCESS',
      actorUsuarioId: 'user-001',
      actorRoles: ['PACIENTE'],
      accion: 'auth:login',
      recursoTipo: 'session' as const,
      recursoId: 'ses-123',
      resultado: 'SUCCESS' as const,
      ipOrigen: '192.168.1.10',
      ocurridoEn,
      metadata: {},
    };

    const hash1 = cadena.calcularHash(payload, null);
    const hash2 = cadena.calcularHash(payload, null);

    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
  });

  it('detecta alteraciones si cambian los datos o el prevHash', () => {
    const ocurridoEn = new Date('2026-11-11T12:00:00Z');
    const payload1 = {
      tipoEvento: 'LOGIN_SUCCESS',
      actorUsuarioId: 'user-001',
      actorRoles: ['PACIENTE'],
      accion: 'auth:login',
      recursoTipo: 'session' as const,
      recursoId: 'ses-123',
      resultado: 'SUCCESS' as const,
      ipOrigen: '192.168.1.10',
      ocurridoEn,
      metadata: {},
    };

    const payload2 = {
      ...payload1,
      resultado: 'DENIED' as const, // Cambio en el resultado
    };

    const hash1 = cadena.calcularHash(payload1, null);
    const hash2 = cadena.calcularHash(payload2, null);

    expect(hash1).not.toBe(hash2);
  });

  it('ejecuta consultas paginadas con ConsultarAuditoriaUseCase', async () => {
    const repo = new RepositorioAuditoriaMock();
    const useCase = new ConsultarAuditoriaUseCase(repo);

    repo.eventos.push(
      new EventoAuditoria({
        id: 'ev-1',
        secuencia: 1,
        tipoEvento: 'ACCESS_DENIED',
        actorUsuarioId: 'hacker-001',
        actorRoles: ['PACIENTE'],
        accion: 'patient:read',
        recursoTipo: 'USER',
        recursoId: 'otro-paciente',
        resultado: 'DENIED',
        ipOrigen: '10.0.0.1',
        userAgent: 'curl',
        ocurridoEn: new Date(),
        metadata: {},
        prevHash: null,
        hash: 'a'.repeat(64),
      }),
    );

    const res = await useCase.ejecutar({
      auditorUsuarioId: 'auditor-999',
      resultado: 'DENIED',
      page: 1,
      pageSize: 20,
    });

    expect(res.total).toBe(1);
    expect(res.items[0]!.resultado).toBe('DENIED');
  });
});
