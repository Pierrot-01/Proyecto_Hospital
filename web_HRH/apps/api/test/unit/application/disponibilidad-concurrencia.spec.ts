import { describe, expect, it, vi } from 'vitest';
import { ConsultarDisponibilidadUseCase } from '../../../src/modules/appointments/application/use-cases/consultar-disponibilidad.usecase';
import { invalidarCacheDisponibilidad } from '../../../src/modules/appointments/application/services/cache-disponibilidad';

describe('Disponibilidad bajo alta concurrencia', () => {
  it('100 consultas iguales y simultáneas hacen una sola lectura a la base de datos', async () => {
    let resolver: (v: unknown[]) => void = () => undefined;
    const repo = {
      findSchedules: vi.fn(() => new Promise<unknown[]>((r) => { resolver = r; })),
      findOccupiedSlots: vi.fn(async () => []),
      findActiveScheduleBlocks: vi.fn(async () => []),
    };
    const uc = new ConsultarDisponibilidadUseCase(repo as never);
    const input = { specialtyId: 'esp-1', dateFrom: '2026-12-14', dateTo: '2026-12-18' } as never;

    const consultas = Array.from({ length: 100 }, () => uc.execute(input));
    resolver([]);
    const resultados = await Promise.all(consultas);

    expect(repo.findSchedules).toHaveBeenCalledTimes(1);
    expect(resultados.every((r) => r.total === 0)).toBe(true);
  });

  it('invalida la caché con SCAN por lotes, sin KEYS', async () => {
    const redis = {
      scan: vi.fn()
        .mockResolvedValueOnce(['7', ['cache:availability:a']])
        .mockResolvedValueOnce(['0', ['cache:availability:b']]),
      del: vi.fn(async () => 1),
      keys: vi.fn(),
    };
    await invalidarCacheDisponibilidad(redis as never);
    expect(redis.scan).toHaveBeenCalledTimes(2);
    expect(redis.del).toHaveBeenCalledTimes(2);
    expect(redis.keys).not.toHaveBeenCalled();
  });
});
