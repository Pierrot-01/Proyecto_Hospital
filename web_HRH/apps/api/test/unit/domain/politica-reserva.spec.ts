import { describe, expect, it } from 'vitest';
import { PoliticaReservaCita } from '../../../src/modules/appointments/domain/policies/politica-reserva';

describe('PoliticaReservaCita', () => {
  const fechaActual = new Date('2026-11-20T08:00:00Z');
  const cardiologiaId = 'spec-cardio-01';
  const pediatriaId = 'spec-pediatria-02';

  it('permite reservar cuando no hay citas previas', () => {
    const nuevaFecha = new Date('2026-11-21T09:00:00Z');
    const resultado = PoliticaReservaCita.validarNuevaReserva([], cardiologiaId, nuevaFecha, fechaActual);

    expect(resultado.permitida).toBe(true);
    expect(resultado.razonRechazo).toBeUndefined();
  });

  it('rechaza reserva si la fecha solicitada está en el pasado', () => {
    const fechaPasada = new Date('2026-11-19T08:00:00Z');
    const resultado = PoliticaReservaCita.validarNuevaReserva([], cardiologiaId, fechaPasada, fechaActual);

    expect(resultado.permitida).toBe(false);
    expect(resultado.razonRechazo).toContain('pasadas');
  });

  it('rechaza reserva si el paciente ya tiene cita en la misma especialidad el mismo día', () => {
    const citasExistentes = [
      {
        especialidadId: cardiologiaId,
        fechaHora: new Date('2026-11-21T08:30:00Z'),
        estado: 'RESERVADA',
      },
    ];

    const nuevaFechaMismoDia = new Date('2026-11-21T11:00:00Z');
    const resultado = PoliticaReservaCita.validarNuevaReserva(
      citasExistentes,
      cardiologiaId,
      nuevaFechaMismoDia,
      fechaActual,
    );

    expect(resultado.permitida).toBe(false);
    expect(resultado.razonRechazo).toContain('ya tiene una cita reservada para esta especialidad');
  });

  it('permite reservar en otra especialidad el mismo día si no hay cruce exacto de horario', () => {
    const citasExistentes = [
      {
        especialidadId: cardiologiaId,
        fechaHora: new Date('2026-11-21T08:30:00Z'),
        estado: 'RESERVADA',
      },
    ];

    const nuevaFechaPediatria = new Date('2026-11-21T11:00:00Z');
    const resultado = PoliticaReservaCita.validarNuevaReserva(
      citasExistentes,
      pediatriaId,
      nuevaFechaPediatria,
      fechaActual,
    );

    expect(resultado.permitida).toBe(true);
  });

  it('rechaza reserva si hay cruce exacto de horario incluso en especialidad diferente', () => {
    const citasExistentes = [
      {
        especialidadId: cardiologiaId,
        fechaHora: new Date('2026-11-21T08:30:00Z'),
        estado: 'RESERVADA',
      },
    ];

    const cruceExacto = new Date('2026-11-21T08:30:00Z');
    const resultado = PoliticaReservaCita.validarNuevaReserva(
      citasExistentes,
      pediatriaId,
      cruceExacto,
      fechaActual,
    );

    expect(resultado.permitida).toBe(false);
    expect(resultado.razonRechazo).toContain('mismo horario');
  });

  it('ignora citas que ya estaban canceladas para el control de duplicidad', () => {
    const citasExistentes = [
      {
        especialidadId: cardiologiaId,
        fechaHora: new Date('2026-11-21T08:30:00Z'),
        estado: 'CANCELADA',
      },
    ];

    const nuevaFechaMismoDia = new Date('2026-11-21T11:00:00Z');
    const resultado = PoliticaReservaCita.validarNuevaReserva(
      citasExistentes,
      cardiologiaId,
      nuevaFechaMismoDia,
      fechaActual,
    );

    expect(resultado.permitida).toBe(true);
  });
});
