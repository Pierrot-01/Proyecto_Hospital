import { describe, expect, it, vi } from 'vitest';
import { VincularMedicoUseCase } from '../../../src/modules/appointments/application/use-cases/vincular-medico.usecase';
import { CambiarPasswordUseCase } from '../../../src/modules/identity/application/use-cases/cambiar-password.usecase';
import { AutorizarAccesoUseCase } from '../../../src/modules/identity/application/use-cases/autorizar-acceso.usecase';
import { ListarResultadosServicioUseCase } from '../../../src/modules/diagnostics/application/use-cases/listar-resultados-servicio.usecase';
import { ConsultarProximasCitasAsistenteUseCase } from '../../../src/modules/rag/application/use-cases/consultar-proximas-citas-asistente.usecase';

const auditoria = () => ({ append: vi.fn(async () => undefined) });

// ---------------------------------------------------------------------------
describe('Registrar médico (vincular cuenta con especialidad y CMP)', () => {
  const usuario = { id: 'u1', nombres: 'Ana', apellidos: 'Quispe' };
  const especialidad = { id: 'esp-rad', name: 'Radiología' };
  const entrada = { userId: 'u1', specialtyId: 'esp-rad', cmpNumber: 'cmp-1234', rneNumber: 'RNE-55' };

  function crear(o: { usuario?: unknown; roles?: string[]; esp?: unknown; cmp?: unknown; doctor?: unknown } = {}) {
    const repo = {
      findSpecialtyById: vi.fn(async () => ('esp' in o ? o.esp : especialidad)),
      findDoctorByCmp: vi.fn(async () => o.cmp ?? null),
      findDoctorByUserId: vi.fn(async () => o.doctor ?? null),
      createDoctor: vi.fn(async () => undefined),
      listDoctors: vi.fn(async () => [
        { id: 'd1', userId: 'u1', fullName: 'Dr. Ana Quispe', cmpNumber: 'CMP-1', rneNumber: null, specialtyId: 'e', specialtyName: 'Radiología', active: undefined },
      ]),
    };
    const usuarios = {
      findById: vi.fn(async () => ('usuario' in o ? o.usuario : usuario)),
      findRoles: vi.fn(async () => o.roles ?? ['MEDICO']),
    };
    const audit = auditoria();
    return { uc: new VincularMedicoUseCase(repo as never, usuarios as never, audit as never), repo, audit };
  }

  it('registra al médico, lo audita y devuelve su perfil', async () => {
    const { uc, repo, audit } = crear();
    const r = await uc.ejecutar(entrada, 'admin-1');
    expect(r.fullName).toBe('Dr. Ana Quispe');
    expect(r.specialtyName).toBe('Radiología');
    expect(r.active).toBe(true);
    expect(repo.createDoctor).toHaveBeenCalledOnce();
    expect(audit.append).toHaveBeenCalledWith(expect.objectContaining({ tipoEvento: 'DOCTOR_LINKED' }));
  });

  it('404 si la cuenta no existe', async () => {
    await expect(crear({ usuario: null }).uc.ejecutar(entrada, 'a')).rejects.toMatchObject({ status: 404 });
  });

  it('422 si la cuenta no tiene el rol MEDICO', async () => {
    await expect(crear({ roles: ['PACIENTE'] }).uc.ejecutar(entrada, 'a')).rejects.toMatchObject({ status: 422 });
  });

  it('404 si la especialidad no existe', async () => {
    await expect(crear({ esp: null }).uc.ejecutar(entrada, 'a')).rejects.toMatchObject({ status: 404 });
  });

  it('409 si el CMP ya está registrado', async () => {
    const e = crear({ cmp: { id: 'otro' } }).uc.ejecutar(entrada, 'a');
    await expect(e).rejects.toMatchObject({ status: 409 });
    await expect(crear({ cmp: { id: 'otro' } }).uc.ejecutar(entrada, 'a')).rejects.toThrow('CMP-1234');
  });

  it('409 si el usuario ya es médico', async () => {
    await expect(crear({ doctor: { id: 'd' } }).uc.ejecutar(entrada, 'a')).rejects.toMatchObject({ status: 409 });
  });

  it('lista médicos y asume activo cuando el dato falta', async () => {
    const { uc } = crear();
    const lista = await uc.listar({ onlyActive: true });
    expect(lista[0]?.active).toBe(true);
    expect(lista[0]?.fullName).toBe('Dr. Ana Quispe');
  });
});

// ---------------------------------------------------------------------------
describe('Cambiar contraseña', () => {
  const ahora = new Date('2026-12-10T12:00:00Z');
  function crear(o: { usuario?: unknown; claveOk?: boolean } = {}) {
    const usuarios = {
      findById: vi.fn(async () => ('usuario' in o ? o.usuario : { id: 'u1', passwordHash: 'hash-viejo' })),
      updatePasswordHash: vi.fn(async () => undefined),
    };
    const hasher = { verify: vi.fn(async () => o.claveOk ?? true), hash: vi.fn(async () => 'hash-nuevo') };
    const sesiones = { revokeAllByUserExcept: vi.fn(async () => undefined) };
    const audit = auditoria();
    const uc = new CambiarPasswordUseCase(usuarios as never, hasher as never, sesiones as never, { ahora: () => ahora } as never, audit as never);
    return { uc, usuarios, sesiones, audit };
  }
  const entrada = { usuarioId: 'u1', sessionId: 's1', roles: ['PACIENTE'], currentPassword: 'Vieja#Clave2025x', newPassword: 'MiCita#Huamanga2026', ip: '1.1.1.1', userAgent: null };

  it('guarda el nuevo hash, cierra las demás sesiones y audita', async () => {
    const { uc, usuarios, sesiones, audit } = crear();
    await uc.execute(entrada);
    expect(usuarios.updatePasswordHash).toHaveBeenCalledWith('u1', 'hash-nuevo', ahora);
    expect(sesiones.revokeAllByUserExcept).toHaveBeenCalledWith('u1', 's1', ahora, 'PASSWORD_CHANGED');
    expect(audit.append).toHaveBeenCalledWith(expect.objectContaining({ tipoEvento: 'PASSWORD_CHANGED' }));
  });

  it('401 si la sesión no tiene usuario', async () => {
    await expect(crear({ usuario: null }).uc.execute(entrada)).rejects.toMatchObject({ status: 401 });
  });

  it('401 si la contraseña actual es incorrecta, sin tocar nada', async () => {
    const { uc, usuarios } = crear({ claveOk: false });
    await expect(uc.execute(entrada)).rejects.toMatchObject({ status: 401 });
    expect(usuarios.updatePasswordHash).not.toHaveBeenCalled();
  });

  it('422 si la nueva contraseña no cumple la política', async () => {
    const { uc, usuarios } = crear();
    await expect(uc.execute({ ...entrada, newPassword: 'corta' })).rejects.toMatchObject({ status: 422 });
    expect(usuarios.updatePasswordHash).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe('Autorizar acceso (RBAC + titularidad + representación)', () => {
  const representacion = {
    pacienteId: 'pac-1',
    representanteUsuarioId: 'rep-1',
    estaVigente: () => true,
    cubreAlcance: () => true,
  };
  const crear = (activa: unknown = null) =>
    new AutorizarAccesoUseCase({ findActive: vi.fn(async () => activa) } as never);

  it('niega si falta el permiso RBAC', async () => {
    const r = await crear().ejecutar({ usuarioId: 'u', roles: ['PACIENTE'], permisoRequerido: 'user:manage' });
    expect(r.autorizado).toBe(false);
    expect(r.motivo).toContain('user:manage');
  });

  it('acceso global cuando no hay paciente objetivo', async () => {
    const r = await crear().ejecutar({ usuarioId: 'u', roles: ['ADMINISTRADOR'], permisoRequerido: 'user:manage' });
    expect(r).toEqual({ autorizado: true, tipoAcceso: 'GLOBAL' });
  });

  it('el titular accede a sus propios datos', async () => {
    const r = await crear().ejecutar({ usuarioId: 'pac-1', roles: ['PACIENTE'], recursoPacienteId: 'pac-1' });
    expect(r).toEqual({ autorizado: true, tipoAcceso: 'TITULAR' });
  });

  it('el representante con representación vigente accede', async () => {
    const r = await crear(representacion).ejecutar({ usuarioId: 'rep-1', roles: ['REPRESENTANTE'], recursoPacienteId: 'pac-1', alcanceRepresentacion: 'RESULTADOS' as never });
    expect(r).toEqual({ autorizado: true, tipoAcceso: 'REPRESENTANTE' });
  });

  it('un tercero sin representación queda fuera', async () => {
    const r = await crear(null).ejecutar({ usuarioId: 'extraño', roles: ['PACIENTE'], recursoPacienteId: 'pac-1' });
    expect(r.autorizado).toBe(false);
    expect(r.motivo).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
describe('Listar resultados por servicio', () => {
  const base = {
    tipoServicio: 'LABORATORIO', areaOModalidad: 'Hematología', codigoExamen: 'HEM-1', nombreExamen: 'Hemograma',
    version: 1, creadoEn: new Date('2026-12-01T10:00:00Z'), qrPayload: null, motivoRechazo: null,
  };
  const resultados = [
    { ...base, id: 'r1', pacienteId: 'p1', estado: 'VALIDADO', medicoValidadorId: 'd1', validadoEn: new Date('2026-12-02T10:00:00Z') },
    { ...base, id: 'r2', pacienteId: 'p2', estado: 'RECHAZADO', medicoValidadorId: 'd-borrado', motivoRechazo: 'Muestra hemolizada' },
    { ...base, id: 'r3', pacienteId: 'p1', estado: 'PENDIENTE_VALIDACION', medicoValidadorId: null },
  ];
  function crear(o: { pacientePorDoc?: unknown } = {}) {
    const repo = {
      findByServiceType: vi.fn(async () => resultados),
      findAssetsByResultId: vi.fn(async (id: string) => (id === 'r1' ? [{ id: 'a1', fileName: 'x.png', mimeType: 'image/png', sizeBytes: 10, assetOrder: 1 }] : [])),
    };
    const pacientes = {
      findByDocumentNumber: vi.fn(async () => ('pacientePorDoc' in o ? o.pacientePorDoc : { id: 'p1' })),
      findById: vi.fn(async (id: string) => (id === 'p1' ? { documentNumber: '72514836', firstName: 'Ana', lastName: 'Quispe' } : null)),
    };
    const disp = { findDoctorById: vi.fn(async (id: string) => (id === 'd1' ? { fullName: 'Dra. Sofía', cmpNumber: 'CMP-9' } : null)) };
    return { uc: new ListarResultadosServicioUseCase(repo as never, pacientes as never, disp as never), repo };
  }

  it('arma cada resultado con estado legible, médico, paciente e imágenes', async () => {
    const items = await crear().uc.ejecutar('LABORATORIO' as never);
    expect(items.map((i) => i.displayStatus)).toEqual(['Publicado y Validado', 'Devuelto para corrección', 'En proceso de validación médica']);
    expect(items[0]).toMatchObject({ doctorName: 'Dra. Sofía', doctorCmp: 'CMP-9', patientName: 'Ana Quispe', validatedAt: '2026-12-02T10:00:00.000Z' });
    expect(items[0]?.assets).toHaveLength(1);
    expect(items[1]).toMatchObject({ doctorName: null, rejectionReason: 'Muestra hemolizada', validatedAt: null });
    expect(items[1]).not.toHaveProperty('patientName');
  });

  it('filtra por documento del paciente', async () => {
    const { uc, repo } = crear();
    await uc.ejecutar('LABORATORIO' as never, { patientDocument: '72514836', status: 'VALIDADO' as never });
    expect(repo.findByServiceType).toHaveBeenCalledWith('LABORATORIO', { status: 'VALIDADO', patientId: 'p1' });
  });

  it('devuelve vacío si el documento no corresponde a ningún paciente', async () => {
    const { uc, repo } = crear({ pacientePorDoc: null });
    expect(await uc.ejecutar('IMAGENES' as never, { patientDocument: '00000001' })).toEqual([]);
    expect(repo.findByServiceType).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe('Asistente: próximas citas del paciente', () => {
  const futuro = new Date(Date.now() + 3 * 864e5);
  const otroFuturo = new Date(Date.now() + 1 * 864e5);
  function crear(o: { paciente?: unknown; citas?: unknown[] } = {}) {
    const pacientes = { findByUserId: vi.fn(async () => ('paciente' in o ? o.paciente : { id: 'p1' })) };
    const citas = { findActiveByPatientId: vi.fn(async () => o.citas ?? []) };
    const disp = {
      listSpecialties: vi.fn(async () => [{ id: 'e1', name: 'Cardiología' }]),
      findDoctorById: vi.fn(async (id: string) => (id === 'm1' ? { fullName: 'Dr. Juan Pérez' } : null)),
    };
    return new ConsultarProximasCitasAsistenteUseCase(pacientes as never, citas as never, disp as never);
  }

  it('pide iniciar sesión si la persona es anónima', async () => {
    const r = await crear().ejecutar();
    expect(r.requiereAutenticacion).toBe(true);
    expect(r.mensaje).toContain('Ley N° 29733');
  });

  it('avisa si la cuenta no tiene ficha de paciente', async () => {
    const r = await crear({ paciente: null }).ejecutar('u1');
    expect(r.citas).toEqual([]);
    expect(r.mensaje).toContain('no se encuentra vinculada');
  });

  it('avisa si no hay citas futuras reservadas', async () => {
    const r = await crear({ citas: [{ estado: 'CANCELADA', fechaHora: futuro }] }).ejecutar('u1');
    expect(r.mensaje).toContain('no tiene citas médicas programadas');
  });

  it('lista las citas futuras ordenadas por fecha, con especialidad y médico', async () => {
    const r = await crear({
      citas: [
        { codigo: 'CIT-2', estado: 'RESERVADA', fechaHora: futuro, medicoId: 'm1', especialidadId: 'e1', consultorio: 'C-12' },
        { codigo: 'CIT-1', estado: 'RESERVADA', fechaHora: otroFuturo, medicoId: 'm-x', especialidadId: 'e-x', consultorio: 'C-3' },
        { codigo: 'CIT-0', estado: 'RESERVADA', fechaHora: new Date(Date.now() - 864e5), medicoId: 'm1', especialidadId: 'e1', consultorio: 'C-1' },
      ],
    }).ejecutar('u1');
    expect(r.citas.map((c) => c.codigo)).toEqual(['CIT-1', 'CIT-2']);
    expect(r.citas[0]).toMatchObject({ especialidad: 'Especialidad Médica', medico: 'Médico Asignado' });
    expect(r.citas[1]).toMatchObject({ especialidad: 'Cardiología', medico: 'Dr. Juan Pérez', consultorio: 'C-12' });
    expect(r.mensaje).toContain('CIT-2');
  });
});
