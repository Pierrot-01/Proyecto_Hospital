import { describe, expect, it } from 'vitest';
import { Sesion } from '../../../src/modules/identity/domain/entities/sesion';
import { PoliticaSesion } from '../../../src/modules/identity/domain/value-objects/politica-sesion';

const inicio = new Date('2026-12-10T08:00:00Z');
const props = {
  id: 's1',
  usuarioId: 'u1',
  refreshTokenHash: 'rt-hash',
  csrfSecretHash: 'csrf-hash',
  ipOrigen: '10.0.0.1',
  userAgent: 'Firefox',
  estado: 'ACTIVA' as const,
  creadaEn: inicio,
  ultimoUsoEn: inicio,
  expiraAbsolutaEn: new Date('2026-12-10T16:00:00Z'),
  revocadaEn: null,
  motivoRevocacion: null,
};
const min = (m: number) => new Date(inicio.getTime() + m * 60_000);
// 15 min de inactividad y 8 h como máximo, igual que la configuración del portal.
const politica = new PoliticaSesion(15 * 60_000, 8 * 3_600_000);

describe('Sesión del usuario', () => {
  it('expone sus datos', () => {
    const s = new Sesion(props);
    expect([s.id, s.usuarioId, s.refreshTokenHash, s.csrfSecretHash, s.ipOrigen, s.userAgent]).toEqual(['s1', 'u1', 'rt-hash', 'csrf-hash', '10.0.0.1', 'Firefox']);
    expect(s.creadaEn).toBe(inicio);
    expect(s.ultimoUsoEn).toBe(inicio);
    expect(s.expiraAbsolutaEn.toISOString()).toBe('2026-12-10T16:00:00.000Z');
    expect(s.revocadaEn).toBeNull();
    expect(s.motivoRevocacion).toBeNull();
  });

  it('está vigente mientras está activa y no supera la inactividad', () => {
    const s = new Sesion(props);
    expect(s.estaActiva()).toBe(true);
    expect(s.estaVigente(min(10), politica)).toBe(true);
    expect(s.estaVigente(min(16), politica)).toBe(false);
  });

  it('al revocarla guarda el motivo y deja de estar vigente', () => {
    const s = new Sesion(props).revocar('PASSWORD_CHANGED', min(5));
    expect(s.estado).toBe('REVOCADA');
    expect(s.motivoRevocacion).toBe('PASSWORD_CHANGED');
    expect(s.revocadaEn).toEqual(min(5));
    expect(s.estaVigente(min(6), politica)).toBe(false);
  });

  it('cerrar sesión y expirar dejan el motivo correspondiente', () => {
    expect(new Sesion(props).cerrar(min(1))).toMatchObject({ estado: 'CERRADA', motivoRevocacion: 'LOGOUT' });
    expect(new Sesion(props).expirar(min(20))).toMatchObject({ estado: 'EXPIRADA', motivoRevocacion: 'EXPIRACION' });
  });

  it('una sesión revocada no cambia la original (inmutable)', () => {
    const original = new Sesion(props);
    original.revocar('X', min(1));
    expect(original.estado).toBe('ACTIVA');
  });

  it('rechaza una política de sesión incoherente', () => {
    expect(() => new PoliticaSesion(0, 1000)).toThrow();
    expect(() => new PoliticaSesion(5000, 1000)).toThrow();
  });
});
