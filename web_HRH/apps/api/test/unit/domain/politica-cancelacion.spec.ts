import { describe, expect, it } from 'vitest';
import { PoliticaCancelacionCita } from '../../../src/modules/appointments/domain/policies/politica-cancelacion';

describe('PoliticaCancelacionCita', () => {
  const fechaActual = new Date('2026-11-20T10:00:00Z');

  it('permite cancelar si faltan más de 24 horas para la cita', () => {
    const fechaCita = new Date('2026-11-22T10:00:00Z'); // 48 horas después
    const resultado = PoliticaCancelacionCita.evaluar(fechaCita, fechaActual, false);

    expect(resultado.permitida).toBe(true);
    expect(resultado.horasRestantes).toBe(48);
    expect(resultado.razonRechazo).toBeUndefined();
  });

  it('permite cancelar en el límite exacto de 24 horas', () => {
    const fechaCita = new Date('2026-11-21T10:00:00Z'); // 24 horas después
    const resultado = PoliticaCancelacionCita.evaluar(fechaCita, fechaActual, false);

    expect(resultado.permitida).toBe(true);
    expect(resultado.horasRestantes).toBe(24);
  });

  it('rechaza cancelación si faltan menos de 24 horas (ej. 23.5 horas)', () => {
    const fechaCita = new Date('2026-11-21T09:30:00Z'); // 23.5 horas después
    const resultado = PoliticaCancelacionCita.evaluar(fechaCita, fechaActual, false);

    expect(resultado.permitida).toBe(false);
    expect(resultado.horasRestantes).toBeCloseTo(23.5, 1);
    expect(resultado.razonRechazo).toContain('al menos 24 horas');
  });

  it('rechaza cancelación si la cita ya ocurrió en el pasado', () => {
    const fechaCita = new Date('2026-11-19T10:00:00Z'); // en el pasado
    const resultado = PoliticaCancelacionCita.evaluar(fechaCita, fechaActual, false);

    expect(resultado.permitida).toBe(false);
    expect(resultado.razonRechazo).toContain('ya ocurrió');
  });

  it('permite al personal hospitalario cancelar citas dentro de las 24 horas por fuerza mayor', () => {
    const fechaCita = new Date('2026-11-20T12:00:00Z'); // 2 horas después
    const resultado = PoliticaCancelacionCita.evaluar(fechaCita, fechaActual, true);

    expect(resultado.permitida).toBe(true);
  });
});
