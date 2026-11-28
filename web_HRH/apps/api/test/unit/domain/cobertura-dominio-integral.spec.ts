import { describe, expect, it } from 'vitest';
import { Medico } from '../../../src/modules/appointments/domain/entities/medico';
import { Especialidad } from '../../../src/modules/appointments/domain/entities/especialidad';
import { HorarioMedico } from '../../../src/modules/appointments/domain/entities/horario-medico';
import { AlcanceAuditoria } from '../../../src/modules/identity/domain/entities/alcance-auditoria';
import { Permiso } from '../../../src/modules/identity/domain/entities/permiso';
import { Rol } from '../../../src/modules/identity/domain/entities/rol';
import { PoliticaRepresentacion } from '../../../src/modules/identity/domain/services/politica-representacion';
import { TiempoExpiracion } from '../../../src/modules/diagnostics/domain/value-objects/tiempo-expiracion';

describe('Comportamiento de dominio integral (001, 003 y 006)', () => {
  describe('Medico, Especialidad y HorarioMedico (Feature 003)', () => {
    it('valida reglas de Medico, normaliza CMP/RNE y gestiona activación/desactivación', () => {
      expect(
        () =>
          new Medico({
            id: 'm1',
            userId: '',
            specialtyId: 's1',
            cmpNumber: 'CMP-1234',
            active: true,
          }),
      ).toThrow('ID de usuario es obligatorio');

      expect(
        () =>
          new Medico({
            id: 'm1',
            userId: 'u1',
            specialtyId: '',
            cmpNumber: 'CMP-1234',
            active: true,
          }),
      ).toThrow('especialidad es obligatoria');

      expect(
        () =>
          new Medico({
            id: 'm1',
            userId: 'u1',
            specialtyId: 's1',
            cmpNumber: '123',
            active: true,
          }),
      ).toThrow('CMP debe tener al menos 4 caracteres');

      const medico = new Medico({
        id: 'm1',
        userId: 'u1',
        specialtyId: 's1',
        cmpNumber: ' cmp-45812 ',
        rneNumber: ' RNE-901 ',
        active: true,
      });

      expect(medico.id).toBe('m1');
      expect(medico.userId).toBe('u1');
      expect(medico.specialtyId).toBe('s1');
      expect(medico.cmpNumber).toBe('CMP-45812');
      expect(medico.rneNumber).toBe('RNE-901');
      expect(medico.active).toBe(true);

      medico.desactivar();
      expect(medico.active).toBe(false);
      medico.activar();
      expect(medico.active).toBe(true);
      expect(medico.toJSON().cmpNumber).toBe('CMP-45812');
    });

    it('actualiza y activa/desactiva Especialidad y consulta propiedades de HorarioMedico', () => {
      const esp = new Especialidad({
        id: 'esp-1',
        code: 'CARDIO',
        name: 'Cardiología',
        description: 'Atención cardiovascular',
        active: true,
      });
      esp.actualizar({ name: 'Cardiología Clínica', description: 'Diagnóstico y control' });
      esp.desactivar();
      expect(esp.active).toBe(false);
      esp.activar();
      expect(esp.active).toBe(true);
      expect(esp.toJSON().name).toBe('Cardiología Clínica');

      expect(
        () =>
          new HorarioMedico({
            id: 'h-bad',
            medicoId: 'm1',
            diaSemana: 8,
            horaInicio: '08:00',
            horaFin: '12:00',
            duracionMinutos: 20,
            consultorio: 'Consultorio 101',
            activo: true,
          }),
      ).toThrow('Día de semana inválido');

      expect(
        () =>
          new HorarioMedico({
            id: 'h-bad2',
            medicoId: 'm1',
            diaSemana: 1,
            horaInicio: '08:00',
            horaFin: '12:00',
            duracionMinutos: 0,
            consultorio: 'Consultorio 101',
            activo: true,
          }),
      ).toThrow('mayor a cero');

      const horario = new HorarioMedico({
        id: 'h-1',
        medicoId: 'm1',
        diaSemana: 1,
        horaInicio: '08:00',
        horaFin: '09:00',
        duracionMinutos: 20,
        consultorio: 'Consultorio 101',
        activo: true,
      });
      expect(horario.id).toBe('h-1');
      expect(horario.medicoId).toBe('m1');
      expect(horario.diaSemana).toBe(1);
      expect(horario.horaInicio).toBe('08:00');
      expect(horario.horaFin).toBe('09:00');
      expect(horario.duracionMinutos).toBe(20);
      expect(horario.consultorio).toBe('Consultorio 101');
      expect(horario.activo).toBe(true);
      expect(horario.toJSON().consultorio).toBe('Consultorio 101');

      // 2026-11-30 es lunes en America/Lima (diaSemana = 1) -> genera 3 cupos (08:00, 08:20, 08:40 -05:00)
      const cuposLunes = horario.generarCuposParaFecha('2026-11-30');
      expect(cuposLunes.map((d) => d.toISOString())).toEqual([
        '2026-11-30T13:00:00.000Z',
        '2026-11-30T13:20:00.000Z',
        '2026-11-30T13:40:00.000Z',
      ]);
      // Martes (diaSemana = 2) -> 0 cupos
      expect(horario.generarCuposParaFecha('2026-12-01')).toHaveLength(0);

      const inactivo = new HorarioMedico({ ...horario.toJSON(), activo: false });
      expect(inactivo.generarCuposParaFecha('2026-11-30')).toHaveLength(0);
    });
  });

  describe('Rol, Permiso, AlcanceAuditoria y PoliticaRepresentacion (Feature 001)', () => {
    it('valida códigos de rol, permisos y alcances de auditoría', () => {
      expect(Rol.esRolValido('ADMINISTRADOR')).toBe(true);
      expect(Rol.esRolValido('ROL_FICTICIO')).toBe(false);

      const rol = new Rol({
        codigo: 'AUDITOR',
        nombre: 'Auditor',
        descripcion: 'Auditoría forense',
        esSistema: true,
      });
      expect(rol.codigo).toBe('AUDITOR');
      expect(rol.nombre).toBe('Auditor');
      expect(rol.descripcion).toBe('Auditoría forense');
      expect(rol.esSistema).toBe(true);

      expect(Permiso.crearCodigo('audit', 'read', 'scoped')).toBe('audit:read:scoped');
      const permiso = new Permiso({
        codigo: 'audit:read:scoped',
        recurso: 'audit',
        accion: 'read',
        alcance: 'SCOPED',
        descripcion: 'Lectura acotada de auditoría',
      });
      expect(permiso.codigo).toBe('audit:read:scoped');
      expect(permiso.recurso).toBe('audit');
      expect(permiso.accion).toBe('read');
      expect(permiso.alcance).toBe('SCOPED');
      expect(permiso.descripcion).toBe('Lectura acotada de auditoría');

      const activo = new AlcanceAuditoria({
        id: 'alc-1',
        auditorUsuarioId: 'aud-1',
        tipoAlcance: 'MODULE',
        referencia: 'DIAGNOSTICS',
        otorgadoPor: 'adm-1',
        otorgadoEn: new Date(),
        revocadoEn: null,
      });
      expect(activo.id).toBe('alc-1');
      expect(activo.auditorUsuarioId).toBe('aud-1');
      expect(activo.tipoAlcance).toBe('MODULE');
      expect(activo.referencia).toBe('DIAGNOSTICS');
      expect(activo.otorgadoPor).toBe('adm-1');
      expect(activo.otorgadoEn).toBeInstanceOf(Date);
      expect(activo.revocadoEn).toBeNull();
      expect(activo.estaActivo()).toBe(true);

      const revocado = new AlcanceAuditoria({
        ...{
          id: 'alc-2',
          auditorUsuarioId: 'aud-1',
          tipoAlcance: 'PATIENT' as const,
          referencia: 'pat-1',
          otorgadoPor: 'adm-1',
          otorgadoEn: new Date(),
          revocadoEn: new Date(),
        },
      });
      expect(revocado.estaActivo()).toBe(false);
    });

    it('aplica todas las reglas de PoliticaRepresentacion', () => {
      const politica = new PoliticaRepresentacion();

      expect(() =>
        politica.validarSolicitud({
          pacienteUsuarioId: 'u-pat',
          representanteUsuarioId: 'u-1',
          solicitanteUsuarioId: 'u-1',
          solicitanteEsRepresentante: false,
          solicitanteEsPacienteOResponsable: true,
          solicitanteEsAgenteAdmision: false,
        }),
      ).toThrow('representarse a sí mismo');

      expect(() =>
        politica.validarSolicitud({
          pacienteUsuarioId: 'u-rep',
          representanteUsuarioId: 'u-rep',
          solicitanteUsuarioId: 'u-adm',
          solicitanteEsRepresentante: false,
          solicitanteEsPacienteOResponsable: false,
          solicitanteEsAgenteAdmision: true,
        }),
      ).toThrow('no puede ser el propio paciente');

      expect(() =>
        politica.validarSolicitud({
          pacienteUsuarioId: 'u-pat',
          representanteUsuarioId: 'u-rep2',
          solicitanteUsuarioId: 'u-rep1',
          solicitanteEsRepresentante: true,
          solicitanteEsPacienteOResponsable: false,
          solicitanteEsAgenteAdmision: false,
        }),
      ).toThrow('no puede delegar');

      expect(() =>
        politica.validarSolicitud({
          pacienteUsuarioId: 'u-pat',
          representanteUsuarioId: 'u-rep',
          solicitanteUsuarioId: 'u-otro',
          solicitanteEsRepresentante: false,
          solicitanteEsPacienteOResponsable: false,
          solicitanteEsAgenteAdmision: false,
        }),
      ).toThrow('no está autorizado');

      expect(() =>
        politica.validarSolicitud({
          pacienteUsuarioId: 'u-pat',
          representanteUsuarioId: 'u-rep',
          solicitanteUsuarioId: 'u-adm',
          solicitanteEsRepresentante: false,
          solicitanteEsPacienteOResponsable: false,
          solicitanteEsAgenteAdmision: true,
        }),
      ).not.toThrow();

      expect(() =>
        politica.validarAprobacion({ agenteUsuarioId: 'u-1', representanteUsuarioId: 'u-1' }),
      ).toThrow('no puede aprobar su propia representación');

      expect(() =>
        politica.validarAprobacion({ agenteUsuarioId: 'u-adm', representanteUsuarioId: 'u-rep' }),
      ).not.toThrow();

      const inicio = new Date('2026-12-01T00:00:00Z');
      expect(() => politica.validarVigencia(inicio, inicio)).toThrow('posterior');
      expect(() => politica.validarVigencia(inicio, new Date('2027-01-01T00:00:00Z'))).not.toThrow();
    });
  });

  describe('TiempoExpiracion (Feature 006)', () => {
    it('acepta 900s por defecto y rechaza valores <=0, no enteros o mayores a 900s', () => {
      expect(new TiempoExpiracion().valorEnSegundos).toBe(900);
      expect(new TiempoExpiracion(300).valorEnSegundos).toBe(300);
      expect(() => new TiempoExpiracion(0)).toThrow('entero positivo');
      expect(() => new TiempoExpiracion(-10)).toThrow('entero positivo');
      expect(() => new TiempoExpiracion(12.5)).toThrow('entero positivo');
      expect(() => new TiempoExpiracion(901)).toThrow('no puede superar');
    });
  });
});
