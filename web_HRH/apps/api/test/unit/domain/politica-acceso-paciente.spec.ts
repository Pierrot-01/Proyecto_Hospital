import { describe, expect, it } from 'vitest';
import { PoliticaAccesoPaciente } from '../../../src/modules/identity/domain/services/politica-acceso-paciente';
import { Representacion } from '../../../src/modules/identity/domain/entities/representacion';

describe('PoliticaAccesoPaciente (Titularidad y Representación)', () => {
  const politica = new PoliticaAccesoPaciente();
  const ahora = new Date('2026-11-11T12:00:00Z');

  const crearRepresentacionActiva = (params?: {
    pacienteId?: string;
    representanteUsuarioId?: string;
    alcances?: ('CITAS' | 'RESULTADOS' | 'DATOS_PERSONALES')[];
    estado?: 'ACTIVA' | 'REVOCADA' | 'VENCIDA' | 'PENDIENTE' | 'RECHAZADA';
    iniciaEn?: Date;
    finalizaEn?: Date;
  }) => {
    return new Representacion({
      id: 'rep-001',
      pacienteId: params?.pacienteId ?? 'paciente-hijo-123',
      representanteUsuarioId: params?.representanteUsuarioId ?? 'madre-tutor-456',
      estado: params?.estado ?? 'ACTIVA',
      alcances: params?.alcances ?? ['CITAS', 'RESULTADOS'],
      iniciaEn: params?.iniciaEn ?? new Date('2026-01-01T00:00:00Z'),
      finalizaEn: params?.finalizaEn ?? new Date('2026-12-31T23:59:59Z'),
      solicitadoPor: 'madre-tutor-456',
      otorgadoPor: 'admin-admision-789',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date('2026-01-01T00:00:00Z'),
      actualizadaEn: new Date('2026-01-01T00:00:00Z'),
    });
  };

  it('permite el acceso inmediato si el usuario es el paciente titular (SELF)', () => {
    const resultado = politica.evaluar({
      actorUsuarioId: 'paciente-100',
      pacienteId: 'paciente-100',
      alcanceRequerido: 'RESULTADOS',
      ahora,
    });

    expect(resultado.permitido).toBe(true);
    expect(resultado.tipoAcceso).toBe('TITULAR');
  });

  it('permite el acceso al representante si cuenta con representación activa y vigente', () => {
    const rep = crearRepresentacionActiva();
    const resultado = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'RESULTADOS',
      ahora,
      representacionesActivas: [rep],
    });

    expect(resultado.permitido).toBe(true);
    expect(resultado.tipoAcceso).toBe('REPRESENTANTE');
  });

  it('deniega el acceso si la representación está vencida en fecha', () => {
    const repVencida = crearRepresentacionActiva({
      iniciaEn: new Date('2025-01-01T00:00:00Z'),
      finalizaEn: new Date('2025-12-31T23:59:59Z'), // Venció en 2025
    });

    const resultado = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'CITAS',
      ahora,
      representacionesActivas: [repVencida],
    });

    expect(resultado.permitido).toBe(false);
    expect(resultado.motivo).toMatch(/representaci[oó]n vigente/);
  });

  it('deniega el acceso si la representación fue revocada', () => {
    const repRevocada = crearRepresentacionActiva({
      estado: 'REVOCADA',
    });

    const resultado = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'CITAS',
      ahora,
      representacionesActivas: [repRevocada],
    });

    expect(resultado.permitido).toBe(false);
  });

  it('deniega el acceso si la representación no cubre el alcance requerido', () => {
    const repSoloCitas = crearRepresentacionActiva({
      alcances: ['CITAS'], // Solo tiene permiso para citas, no para resultados médicos
    });

    const resultado = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'RESULTADOS', // Pide resultados
      ahora,
      representacionesActivas: [repSoloCitas],
    });

    expect(resultado.permitido).toBe(false);
  });

  it('deniega el acceso a un tercero sin relación con el paciente', () => {
    const rep = crearRepresentacionActiva();

    const resultado = politica.evaluar({
      actorUsuarioId: 'hacker-o-desconocido-999',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'RESULTADOS',
      ahora,
      representacionesActivas: [rep],
    });

    expect(resultado.permitido).toBe(false);
  });

  it('deniega el acceso si los identificadores son vacíos o inválidos', () => {
    const resultado = politica.evaluar({
      actorUsuarioId: '',
      pacienteId: 'paciente-100',
      alcanceRequerido: 'CITAS',
      ahora,
    });

    expect(resultado.permitido).toBe(false);
  });

  it('deniega el acceso si la representación tiene fechas nulas o incompletas', () => {
    const repSinInicio = new Representacion({
      id: 'rep-sin-inicio',
      pacienteId: 'paciente-hijo-123',
      representanteUsuarioId: 'madre-tutor-456',
      estado: 'ACTIVA',
      alcances: ['CITAS', 'RESULTADOS'],
      iniciaEn: null,
      finalizaEn: new Date('2026-12-31T23:59:59Z'),
      solicitadoPor: 'madre-tutor-456',
      otorgadoPor: 'admin-admision-789',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date('2026-01-01T00:00:00Z'),
      actualizadaEn: new Date('2026-01-01T00:00:00Z'),
    });

    const resSinInicio = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'RESULTADOS',
      ahora,
      representacionesActivas: [repSinInicio],
    });
    expect(resSinInicio.permitido).toBe(false);

    const repSinFin = new Representacion({
      id: 'rep-sin-fin',
      pacienteId: 'paciente-hijo-123',
      representanteUsuarioId: 'madre-tutor-456',
      estado: 'ACTIVA',
      alcances: ['CITAS', 'RESULTADOS'],
      iniciaEn: new Date('2026-01-01T00:00:00Z'),
      finalizaEn: null,
      solicitadoPor: 'madre-tutor-456',
      otorgadoPor: 'admin-admision-789',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date('2026-01-01T00:00:00Z'),
      actualizadaEn: new Date('2026-01-01T00:00:00Z'),
    });

    const resSinFin = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'RESULTADOS',
      ahora,
      representacionesActivas: [repSinFin],
    });
    expect(resSinFin.permitido).toBe(false);
  });

  it('deniega el acceso si la fecha de inicio es futura respecto al momento de acceso', () => {
    const repFutura = crearRepresentacionActiva({
      iniciaEn: new Date('2026-12-01T00:00:00Z'), // En el futuro respecto a ahora (2026-11-11)
      finalizaEn: new Date('2027-12-01T00:00:00Z'),
    });

    const resultado = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'CITAS',
      ahora,
      representacionesActivas: [repFutura],
    });

    expect(resultado.permitido).toBe(false);
  });

  it('deniega el acceso si la representación está en estado PENDIENTE o RECHAZADA', () => {
    const repPendiente = crearRepresentacionActiva({ estado: 'PENDIENTE' });
    const resPendiente = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'RESULTADOS',
      ahora,
      representacionesActivas: [repPendiente],
    });
    expect(resPendiente.permitido).toBe(false);

    const repRechazada = crearRepresentacionActiva({ estado: 'RECHAZADA' });
    const resRechazada = politica.evaluar({
      actorUsuarioId: 'madre-tutor-456',
      pacienteId: 'paciente-hijo-123',
      alcanceRequerido: 'RESULTADOS',
      ahora,
      representacionesActivas: [repRechazada],
    });
    expect(resRechazada.permitido).toBe(false);
  });
});
