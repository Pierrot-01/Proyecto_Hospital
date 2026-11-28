import { describe, expect, it } from 'vitest';
import { Cita } from '../../../src/modules/appointments/domain/entities/cita';

describe('Cita Entidad', () => {
  const baseProps = {
    id: 'cita-uuid-1',
    codigo: 'CIT-2026-000101',
    pacienteId: 'paciente-uuid-1',
    medicoId: 'medico-uuid-1',
    especialidadId: 'especialidad-uuid-1',
    fechaHora: new Date('2026-11-25T09:00:00Z'),
    estado: 'RESERVADA' as const,
    consultorio: 'Consultorio 104 - Pabellón A',
    canalReserva: 'WEB' as const,
    reservadoPorUsuarioId: 'user-uuid-1',
    creadoEn: new Date('2026-11-20T08:00:00Z'),
    actualizadoEn: new Date('2026-11-20T08:00:00Z'),
  };

  it('instancia correctamente una cita activa', () => {
    const cita = new Cita(baseProps);

    expect(cita.id).toBe(baseProps.id);
    expect(cita.codigo).toBe(baseProps.codigo);
    expect(cita.estaActiva()).toBe(true);
    expect(cita.estado).toBe('RESERVADA');
    expect(cita.version).toBe(1);
  });

  it('permite cancelación por paciente si cumple la ventana de 24 horas', () => {
    const cita = new Cita(baseProps);
    const fechaCancelacion = new Date('2026-11-23T09:00:00Z'); // 48 horas antes

    expect(cita.puedeCancelarsePorPaciente(fechaCancelacion)).toBe(true);
    cita.cancelar('Imposibilidad de transporte', 'user-uuid-1', fechaCancelacion, false);

    expect(cita.estado).toBe('CANCELADA');
    expect(cita.motivoCancelacion).toBe('Imposibilidad de transporte');
    expect(cita.canceladoPorUsuarioId).toBe('user-uuid-1');
    expect(cita.canceladoEn).toEqual(fechaCancelacion);
    expect(cita.version).toBe(2);
    expect(cita.estaActiva()).toBe(false);
  });

  it('lanza error si el paciente intenta cancelar a menos de 24 horas', () => {
    const cita = new Cita(baseProps);
    const fechaCancelacionTardia = new Date('2026-11-24T20:00:00Z'); // faltan 13 horas

    expect(() =>
      cita.cancelar('Motivo tardío', 'user-uuid-1', fechaCancelacionTardia, false),
    ).toThrow('al menos 24 horas de anticipación');
  });

  it('lanza error si se cancela con motivo menor a 5 caracteres', () => {
    const cita = new Cita(baseProps);
    const fechaCancelacion = new Date('2026-11-23T09:00:00Z');

    expect(() =>
      cita.cancelar('No', 'user-uuid-1', fechaCancelacion, false),
    ).toThrow('al menos 5 caracteres');
  });

  it('permite al personal hospitalario cancelar a cualquier hora asignando estado CANCELADA_HOSPITAL', () => {
    const cita = new Cita(baseProps);
    const fechaCancelacionUrgente = new Date('2026-11-25T08:00:00Z'); // 1 hora antes

    cita.cancelar('Médico con descanso médico urgente', 'admin-uuid-1', fechaCancelacionUrgente, true);

    expect(cita.estado).toBe('CANCELADA_HOSPITAL');
    expect(cita.canceladoPorUsuarioId).toBe('admin-uuid-1');
  });

  it('no permite cancelar una cita que ya fue cancelada', () => {
    const cita = new Cita(baseProps);
    const fecha1 = new Date('2026-11-22T09:00:00Z');
    cita.cancelar('Primer motivo de cancelación', 'user-uuid-1', fecha1, false);

    expect(() =>
      cita.cancelar('Segundo intento', 'user-uuid-1', fecha1, false),
    ).toThrow('No se puede cancelar una cita con estado CANCELADA');
  });
});
