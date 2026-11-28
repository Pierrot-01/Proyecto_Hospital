import { describe, expect, it } from 'vitest';
import { PoliticaPassword } from '../../../src/modules/identity/domain/value-objects/politica-password';

describe('PoliticaPassword', () => {
  const politica = new PoliticaPassword();

  it('rechaza una contraseña de 11 caracteres', () => {
    const resultado = politica.validar('Ab3$xyZ9!qR');

    expect(resultado.valida).toBe(false);
    expect(resultado.motivos.join(' ')).toContain('12');
  });

  it('acepta una contraseña fuerte de 12 caracteres', () => {
    const resultado = politica.validar('Ab3$xyZ9!qR2');

    expect(resultado.motivos).toEqual([]);
    expect(resultado.valida).toBe(true);
  });

  it('rechaza una contraseña común aunque cumpla la longitud', () => {
    const resultado = politica.validar('password1234');

    expect(resultado.valida).toBe(false);
    expect(resultado.motivos.join(' ').toLowerCase()).toContain('común');
  });

  it('rechaza una contraseña de 129 caracteres', () => {
    const resultado = politica.validar(`${'Ab3$'.repeat(32)}X`);

    expect(resultado.valida).toBe(false);
    expect(resultado.motivos.join(' ')).toContain('128');
  });
});
