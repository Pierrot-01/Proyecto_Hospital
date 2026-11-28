import { describe, expect, it } from 'vitest';
import {
  PoliticaSesion,
  SESSION_ABSOLUTE_TTL_MS,
  SESSION_IDLE_TTL_MS,
} from '../../../src/modules/identity/domain/value-objects/politica-sesion';

describe('PoliticaSesion', () => {
  const politica = new PoliticaSesion();
  const inicio = new Date('2026-01-01T00:00:00.000Z');

  it('expira por inactividad a los 15 minutos', () => {
    const ultimoUso = new Date(inicio.getTime() + 60_000);

    expect(SESSION_IDLE_TTL_MS).toBe(15 * 60 * 1000);
    expect(politica.expiracionPorInactividad(ultimoUso).getTime()).toBe(
      ultimoUso.getTime() + 15 * 60 * 1000,
    );

    expect(
      politica.estaExpirada(inicio, ultimoUso, new Date(ultimoUso.getTime() + 15 * 60 * 1000 - 1)),
    ).toBe(false);
    expect(
      politica.estaExpirada(inicio, ultimoUso, new Date(ultimoUso.getTime() + 15 * 60 * 1000)),
    ).toBe(true);
  });

  it('expira de forma absoluta a las 8 horas', () => {
    const ultimoUso = new Date(inicio.getTime() + 7 * 60 * 60 * 1000);

    expect(SESSION_ABSOLUTE_TTL_MS).toBe(8 * 60 * 60 * 1000);
    expect(politica.expiracionAbsoluta(inicio).getTime()).toBe(
      inicio.getTime() + 8 * 60 * 60 * 1000,
    );
    expect(
      politica.estaExpirada(inicio, ultimoUso, new Date(inicio.getTime() + 8 * 60 * 60 * 1000)),
    ).toBe(true);
  });

  it('rechaza políticas inválidas', () => {
    expect(() => new PoliticaSesion(0, 1000)).toThrow();
    expect(() => new PoliticaSesion(2000, 1000)).toThrow();
  });
});
