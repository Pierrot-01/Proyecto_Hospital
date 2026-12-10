import { ChangePasswordRequestSchema, NewPasswordSchema, REQUISITOS_CONTRASENA } from '@hhrh/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GestionarMiAgendaUseCase } from '../../../src/modules/appointments/application/use-cases/gestionar-mi-agenda.usecase';

const doctor = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: 'u-medico',
  fullName: 'Dra. Ana DEMO',
  cmpNumber: 'CMP-1',
  specialtyId: '22222222-2222-4222-8222-222222222222',
  specialtyName: 'Cardiología',
  active: true,
};

function crear(opts: { esMedico?: boolean; desactiva?: boolean } = {}) {
  const repo = {
    findDoctorByUserId: vi.fn(async () => (opts.esMedico === false ? null : doctor)),
    deactivateSchedule: vi.fn(async () => opts.desactiva ?? true),
  };
  const configurar = {
    ejecutar: vi.fn(async (input: Record<string, unknown>) => ({ id: 's1', ...input })),
    listar: vi.fn(async () => [
      { id: 'b', dayOfWeek: 3, startTime: '08:00' },
      { id: 'a', dayOfWeek: 1, startTime: '14:00' },
      { id: 'c', dayOfWeek: 1, startTime: '08:00' },
    ]),
  };
  const audit = { append: vi.fn(async () => undefined) };
  const uc = new GestionarMiAgendaUseCase(repo as never, configurar as never, audit as never);
  return { uc, repo, configurar, audit };
}

describe('El médico gestiona su propia agenda', () => {
  it('agrega el turno siempre para el médico de la sesión (no para otro)', async () => {
    const { uc, configurar } = crear();
    await uc.agregar('u-medico', ['MEDICO'], {
      dayOfWeek: 2,
      startTime: '08:00',
      endTime: '12:00',
      slotDurationMinutes: 20,
      consultorio: 'Consultorio 12',
    });
    expect(configurar.ejecutar).toHaveBeenCalledWith(
      expect.objectContaining({ doctorId: doctor.id, dayOfWeek: 2 }),
      'u-medico',
      ['MEDICO'],
    );
  });

  it('lista sus turnos ordenados por día y hora', async () => {
    const { uc } = crear();
    const r = await uc.listar('u-medico');
    expect(r.map((h) => h.id)).toEqual(['c', 'a', 'b']);
  });

  it('solo retira turnos propios y lo audita', async () => {
    const { uc, repo, audit } = crear();
    await uc.quitar('u-medico', ['MEDICO'], 's1');
    expect(repo.deactivateSchedule).toHaveBeenCalledWith('s1', doctor.id);
    expect(audit.append).toHaveBeenCalledWith(expect.objectContaining({ tipoEvento: 'SCHEDULE_DEACTIVATED' }));
  });

  it('responde 404 si el turno no es suyo o no existe', async () => {
    const { uc } = crear({ desactiva: false });
    await expect(uc.quitar('u-medico', ['MEDICO'], 'ajeno')).rejects.toMatchObject({ status: 404 });
  });

  it('responde 404 si la cuenta no está registrada como médico', async () => {
    const { uc } = crear({ esMedico: false });
    await expect(uc.perfil('u-x')).rejects.toMatchObject({ status: 404 });
  });
});

describe('Política de contraseña nueva', () => {
  it('acepta una contraseña que cumple todos los requisitos', () => {
    expect(NewPasswordSchema.safeParse('MiCita#Huamanga2026').success).toBe(true);
  });

  it.each([
    ['Corta#1a', '12 y 128 caracteres'],
    ['sinmayusculas#2026', 'mayúscula'],
    ['SINMINUSCULAS#2026', 'minúscula'],
    ['SinNumeros#Huamanga', 'número'],
    ['SinSimbolos2026Hrh', 'símbolo'],
    [' ConEspacio#2026 ', 'espacios'],
  ])('rechaza %s (falta %s)', (clave, falta) => {
    const r = NewPasswordSchema.safeParse(clave);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message.toLowerCase()).toContain(falta.toLowerCase());
  });

  it('expone 6 requisitos para mostrarlos en pantalla', () => {
    expect(REQUISITOS_CONTRASENA).toHaveLength(6);
  });

  it('la contraseña actual no se exige con la política nueva (cuentas antiguas)', () => {
    const r = ChangePasswordRequestSchema.safeParse({ currentPassword: 'clave-antigua-12', newPassword: 'MiCita#Huamanga2026' });
    expect(r.success).toBe(true);
  });
});
