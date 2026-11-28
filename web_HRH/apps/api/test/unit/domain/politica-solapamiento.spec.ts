import { describe, expect, it } from 'vitest';
import { PoliticaSolapamientoHorario } from '../../../src/modules/appointments/domain/policies/politica-solapamiento';
import { RangoHorario } from '../../../src/modules/appointments/domain/value-objects/rango-horario';

describe('PoliticaSolapamientoHorario & RangoHorario', () => {
  describe('RangoHorario Value Object', () => {
    it('debe crear un rango válido divisible por la duración del cupo', () => {
      const rango = new RangoHorario('08:00', '12:00', 20);
      expect(rango.horaInicioMinutos).toBe(480);
      expect(rango.horaFinMinutos).toBe(720);
      expect(rango.duracionCupoMinutos).toBe(20);
    });

    it('debe rechazar hora de inicio mayor o igual a la hora de fin', () => {
      expect(() => new RangoHorario('13:00', '08:00', 20)).toThrow(
        'La hora de inicio debe ser estrictamente menor que la hora de fin.',
      );
      expect(() => new RangoHorario('10:00', '10:00', 20)).toThrow(
        'La hora de inicio debe ser estrictamente menor que la hora de fin.',
      );
    });

    it('debe rechazar rango horario no divisible exactamente por el cupo', () => {
      // 60 minutos con cupos de 45 min no es divisible
      expect(() => new RangoHorario('08:00', '09:00', 45)).toThrow(
        'debe ser divisible exactamente por la duración del cupo',
      );
    });
  });

  describe('PoliticaSolapamientoHorario', () => {
    const horarioBase = {
      scheduleId: 'sched-1',
      doctorId: 'doc-1',
      dayOfWeek: 1, // Lunes
      startTime: '08:00',
      endTime: '12:00',
      consultorio: 'Consultorio 101',
    };

    it('debe rechazar solapamiento de horario para el mismo médico', () => {
      const colision = PoliticaSolapamientoHorario.verificar(
        {
          doctorId: 'doc-1',
          dayOfWeek: 1,
          startTime: '10:00',
          endTime: '14:00',
          consultorio: 'Consultorio 105',
        },
        [horarioBase],
      );

      expect(colision).not.toBeNull();
      expect(colision?.tipo).toBe('MEDICO_SOLAPADO');
      expect(colision?.mensaje).toContain('El médico ya cuenta con un turno programado');
    });

    it('debe rechazar solapamiento de consultorio físico para médicos distintos', () => {
      const colision = PoliticaSolapamientoHorario.verificar(
        {
          doctorId: 'doc-2', // Otro médico
          dayOfWeek: 1,
          startTime: '09:00',
          endTime: '11:00',
          consultorio: 'Consultorio 101', // Mismo consultorio
        },
        [horarioBase],
      );

      expect(colision).not.toBeNull();
      expect(colision?.tipo).toBe('CONSULTORIO_OCUPADO');
      expect(colision?.mensaje).toContain('ya se encuentra asignado a otro médico');
    });

    it('debe permitir turnos adyacentes contiguos sin solapamiento (ej. 12:00 a 16:00)', () => {
      const colision = PoliticaSolapamientoHorario.verificar(
        {
          doctorId: 'doc-2',
          dayOfWeek: 1,
          startTime: '12:00',
          endTime: '16:00',
          consultorio: 'Consultorio 101',
        },
        [horarioBase],
      );

      expect(colision).toBeNull();
    });

    it('debe permitir mismo horario y consultorio en días de semana diferentes', () => {
      const colision = PoliticaSolapamientoHorario.verificar(
        {
          doctorId: 'doc-2',
          dayOfWeek: 2, // Martes en vez de Lunes
          startTime: '08:00',
          endTime: '12:00',
          consultorio: 'Consultorio 101',
        },
        [horarioBase],
      );

      expect(colision).toBeNull();
    });

    it('debe ignorar el propio horario cuando se proporciona scheduleIdToExclude', () => {
      const colision = PoliticaSolapamientoHorario.verificar(
        {
          scheduleIdToExclude: 'sched-1',
          doctorId: 'doc-1',
          dayOfWeek: 1,
          startTime: '08:00',
          endTime: '12:00',
          consultorio: 'Consultorio 101',
        },
        [horarioBase],
      );

      expect(colision).toBeNull();
    });
  });
});
