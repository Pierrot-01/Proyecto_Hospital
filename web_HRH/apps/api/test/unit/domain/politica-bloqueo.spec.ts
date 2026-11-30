import { describe, expect, it } from 'vitest';
import { Usuario } from '../../../src/modules/identity/domain/entities/usuario';
import {
  DURACION_BLOQUEO_MINUTOS,
  PoliticaBloqueo,
} from '../../../src/modules/identity/domain/services/politica-bloqueo';

function usuarioActivo(ahora: Date): Usuario {
  return Usuario.crear({
    id: '00000000-0000-4000-8000-000000000001',
    tipoDocumento: 'DNI',
    numeroDocumento: '12345678',
    nombres: 'Ana',
    apellidos: 'Pérez',
    email: null,
    telefono: null,
    passwordHash: 'hash',
    ahora,
  }).conEstado('ACTIVO', ahora);
}

describe('PoliticaBloqueo', () => {
  const politica = new PoliticaBloqueo();
  const ahora = new Date('2026-01-01T12:00:00.000Z');

  it('no bloquea la cuenta tras 4 intentos fallidos', () => {
    let usuario = usuarioActivo(ahora);

    for (let intento = 0; intento < 4; intento += 1) {
      usuario = politica.registrarFallo(usuario, ahora);
    }

    expect(usuario.intentosFallidos).toBe(4);
    expect(usuario.estado).toBe('ACTIVO');
    expect(usuario.bloqueadoHasta).toBeNull();
  });

  it('bloquea la cuenta 15 minutos al quinto intento fallido', () => {
    let usuario = usuarioActivo(ahora);

    for (let intento = 0; intento < 5; intento += 1) {
      usuario = politica.registrarFallo(usuario, ahora);
    }

    expect(usuario.intentosFallidos).toBe(5);
    expect(usuario.estado).toBe('BLOQUEADO');
    expect(usuario.bloqueadoHasta?.getTime()).toBe(
      ahora.getTime() + DURACION_BLOQUEO_MINUTOS * 60 * 1000,
    );
    expect(usuario.estaBloqueado(ahora)).toBe(true);
  });

  it('reinicia el contador tras un acceso exitoso', () => {
    let usuario = usuarioActivo(ahora);
    for (let intento = 0; intento < 3; intento += 1) {
      usuario = politica.registrarFallo(usuario, ahora);
    }

    const despues = usuario.conAccesoExitoso(new Date(ahora.getTime() + 60_000));

    expect(despues.intentosFallidos).toBe(0);
    expect(despues.ultimoFalloEn).toBeNull();
    expect(despues.estado).toBe('ACTIVO');
    expect(despues.bloqueadoHasta).toBeNull();
  });

  describe('vencimiento del bloqueo temporal', () => {
    const vencido = new Date(ahora.getTime() + (DURACION_BLOQUEO_MINUTOS + 1) * 60 * 1000);

    function usuarioBloqueadoPorIntentos(): Usuario {
      let usuario = usuarioActivo(ahora);
      for (let intento = 0; intento < 5; intento += 1) {
        usuario = politica.registrarFallo(usuario, ahora);
      }
      return usuario;
    }

    it('vuelve a permitir la autenticación cuando el bloqueo vence', () => {
      const usuario = usuarioBloqueadoPorIntentos();

      expect(usuario.puedeAutenticarse(ahora)).toBe(false);
      expect(usuario.estaBloqueado(vencido)).toBe(false);
      expect(usuario.estaHabilitado(vencido)).toBe(true);
      expect(usuario.puedeAutenticarse(vencido)).toBe(true);
    });

    it('un fallo tras el vencimiento cuenta desde cero y no vuelve a bloquear', () => {
      const usuario = politica.registrarFallo(usuarioBloqueadoPorIntentos(), vencido);

      expect(usuario.intentosFallidos).toBe(1);
      expect(usuario.estado).toBe('ACTIVO');
      expect(usuario.bloqueadoHasta).toBeNull();
      expect(usuario.puedeAutenticarse(vencido)).toBe(true);
    });

    it('mantiene el bloqueo manual de un administrador', () => {
      const usuario = usuarioActivo(ahora).conEstado('BLOQUEADO', ahora);
      const muchoDespues = new Date('2030-01-01T00:00:00.000Z');

      expect(usuario.estaHabilitado(muchoDespues)).toBe(false);
      expect(usuario.puedeAutenticarse(muchoDespues)).toBe(false);
    });

    it('no habilita una cuenta inactiva', () => {
      const usuario = usuarioActivo(ahora).conEstado('INACTIVO', ahora);

      expect(usuario.estaHabilitado(vencido)).toBe(false);
    });
  });
});
