import { describe, expect, it } from 'vitest';
import { dominioParaHost } from '../../../src/modules/identity/presentation/cookies/session-cookies';

const RAILWAY = 'proyectohospital-production.up.railway.app';

describe('dominioParaHost', () => {
  it('mantiene el dominio de Railway cuando la solicitud llega por Railway', () => {
    expect(dominioParaHost(RAILWAY, RAILWAY)).toBe(RAILWAY);
  });

  it('elige el dominio propio cuando hay varios configurados', () => {
    const lista = `${RAILWAY}, portal-hra.tech`;
    expect(dominioParaHost(lista, 'portal-hra.tech')).toBe('portal-hra.tech');
    expect(dominioParaHost(lista, 'www.portal-hra.tech:443')).toBe('portal-hra.tech');
    expect(dominioParaHost(lista, RAILWAY)).toBe(RAILWAY);
  });

  it('deja la cookie ligada al host si no coincide o es local', () => {
    expect(dominioParaHost(RAILWAY, 'otro-sitio.com')).toBeUndefined();
    expect(dominioParaHost('localhost', 'localhost:5173')).toBeUndefined();
    expect(dominioParaHost(undefined, RAILWAY)).toBeUndefined();
  });

  it('no acepta un host que solo termina con el mismo texto', () => {
    expect(dominioParaHost('portal-hra.tech', 'malportal-hra.tech')).toBeUndefined();
  });
});
