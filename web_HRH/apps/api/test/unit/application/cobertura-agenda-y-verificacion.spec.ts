import { describe, expect, it, vi } from 'vitest';
import { ConfigurarAgendaSemanalUseCase } from '../../../src/modules/appointments/application/use-cases/configurar-agenda-semanal.usecase';
import { VerificacionIdentidadUseCase } from '../../../src/modules/identity/application/use-cases/verificacion-identidad.usecase';

// ---------------------------------------------------------------------------
describe('Configurar agenda semanal', () => {
  const doctor = { id: 'd1', active: true, fullName: 'Dr. Juan Pérez', cmpNumber: 'CMP-1', specialtyId: 'e1', specialtyName: 'Cardiología' };
  const turno = { doctorId: 'd1', dayOfWeek: 2, startTime: '08:00', endTime: '12:00', slotDurationMinutes: 20, consultorio: 'C-12' };

  function crear(o: { doctor?: unknown; existentes?: unknown[]; redis?: unknown } = {}) {
    const repo = {
      findDoctorById: vi.fn(async () => ('doctor' in o ? o.doctor : doctor)),
      findAllSchedules: vi.fn(async () => o.existentes ?? []),
      createSchedule: vi.fn(async () => undefined),
    };
    const audit = { append: vi.fn(async () => undefined) };
    return { uc: new ConfigurarAgendaSemanalUseCase(repo as never, audit as never, o.redis as never), repo, audit };
  }

  it('crea el turno, invalida la caché y audita con el rol de quien lo hizo', async () => {
    const redis = { scan: vi.fn(async () => ['0', ['cache:availability:x']]), del: vi.fn(async () => 1) };
    const { uc, repo, audit } = crear({ redis });
    const r = await uc.ejecutar(turno, 'u-med', ['MEDICO']);
    expect(r).toMatchObject({ doctorName: 'Dr. Juan Pérez', specialtyName: 'Cardiología', dayOfWeek: 2, active: true });
    expect(repo.createSchedule).toHaveBeenCalledOnce();
    expect(redis.del).toHaveBeenCalledWith('cache:availability:x');
    expect(audit.append).toHaveBeenCalledWith(expect.objectContaining({ tipoEvento: 'SCHEDULE_CREATED', actorRoles: ['MEDICO'] }));
  });

  it('422 si el médico no existe o está inactivo', async () => {
    await expect(crear({ doctor: null }).uc.ejecutar(turno, 'a')).rejects.toMatchObject({ status: 422 });
    await expect(crear({ doctor: { ...doctor, active: false } }).uc.ejecutar(turno, 'a')).rejects.toMatchObject({ status: 422 });
  });

  it('422 si la hora de inicio no es menor que la de fin', async () => {
    await expect(crear().uc.ejecutar({ ...turno, startTime: '12:00', endTime: '08:00' }, 'a')).rejects.toMatchObject({ status: 422 });
  });

  it('409 si se cruza con otro turno del mismo médico', async () => {
    const existentes = [{ scheduleId: 's0', doctorId: 'd1', dayOfWeek: 2, startTime: '10:00', endTime: '14:00', consultorio: 'C-12', slotDurationMinutes: 20 }];
    const { uc, repo } = crear({ existentes });
    await expect(uc.ejecutar(turno, 'a')).rejects.toMatchObject({ status: 409 });
    expect(repo.createSchedule).not.toHaveBeenCalled();
  });

  it('lista los turnos vigentes', async () => {
    const existentes = [{ scheduleId: 's0', doctorId: 'd1', doctorName: 'Dr. Juan Pérez', cmpNumber: 'CMP-1', specialtyId: 'e1', specialtyName: 'Cardiología', dayOfWeek: 1, startTime: '08:00', endTime: '12:00', slotDurationMinutes: 20, consultorio: 'C-1' }];
    const lista = await crear({ existentes }).uc.listar({ doctorId: 'd1', page: 1, pageSize: 20 });
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ id: 's0', active: true, consultorio: 'C-1' });
  });
});

// ---------------------------------------------------------------------------
describe('Verificación de identidad: revisión por Admisión', () => {
  const ahora = new Date('2026-12-10T12:00:00Z');
  const agente = { userId: 'agente-1', roles: ['AGENTE_ADMISION'], ipOrigin: '10.0.0.1', userAgent: null };
  const solicitud = {
    id: 'sol-1', userId: 'pac-1', estado: 'PENDIENTE', claveAnverso: 'a.jpg', claveReverso: 'r.jpg', claveSelfie: 's.png',
    motivoRechazo: null, creadoEn: new Date('2026-12-09T10:00:00Z'), revisadoEn: null,
  };

  function crear(o: { solicitud?: unknown; paraActualizar?: unknown; registro?: unknown; ultima?: unknown } = {}) {
    const tx = {
      registro: {
        findSolicitudParaActualizar: vi.fn(async () => ('paraActualizar' in o ? o.paraActualizar : solicitud)),
        resolverSolicitud: vi.fn(async () => undefined),
        elevarANivel2: vi.fn(async () => undefined),
      },
      auditoria: { append: vi.fn(async () => undefined) },
    };
    const uow = { execute: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)) };
    const registro = {
      findSolicitud: vi.fn(async () => ('solicitud' in o ? o.solicitud : solicitud)),
      listarPendientes: vi.fn(async () => [{ ...solicitud, documentType: 'DNI', documentNumber: '72514836', nombreCompleto: 'Ana Quispe' }]),
      findRegistro: vi.fn(async () => ('registro' in o ? o.registro : null)),
      findUltimaSolicitud: vi.fn(async () => ('ultima' in o ? o.ultima : null)),
    };
    const storage = { presignGet: vi.fn(async ({ objectKey }: { objectKey: string }) => `https://minio/${objectKey}?firma`) };
    const audit = { append: vi.fn(async () => undefined) };
    const uc = new VerificacionIdentidadUseCase(uow as never, registro as never, storage as never, audit as never, { ahora: () => ahora } as never);
    return { uc, tx, audit, storage };
  }

  it('lista las solicitudes pendientes con los datos del titular', async () => {
    const lista = await crear().uc.listarPendientes();
    expect(lista[0]).toEqual({ id: 'sol-1', userId: 'pac-1', documentType: 'DNI', documentNumber: '72514836', fullName: 'Ana Quispe', status: 'PENDIENTE', createdAt: '2026-12-09T10:00:00.000Z' });
  });

  it('entrega las 3 fotos con URL firmadas de 5 minutos y deja auditoría del acceso', async () => {
    const { uc, audit, storage } = crear();
    const r = await uc.archivos('sol-1', agente);
    expect(r).toEqual({ documentFrontUrl: 'https://minio/a.jpg?firma', documentBackUrl: 'https://minio/r.jpg?firma', selfieUrl: 'https://minio/s.png?firma', expiresInSeconds: 300 });
    expect(storage.presignGet).toHaveBeenCalledTimes(3);
    expect(audit.append).toHaveBeenCalledWith(expect.objectContaining({ tipoEvento: 'EVIDENCE_ACCESS', metadata: { titular: 'pac-1' } }));
  });

  it('404 al pedir las fotos de una solicitud inexistente', async () => {
    await expect(crear({ solicitud: null }).uc.archivos('x', agente)).rejects.toMatchObject({ status: 404 });
  });

  it('una cuenta sin registro de niveles se considera verificada (N2)', async () => {
    expect(await crear().uc.miEstado('u')).toEqual({ accessLevel: 'N2', request: null });
  });

  it('muestra la última solicitud revisada con su motivo', async () => {
    const r = await crear({ registro: { nivel: 'N1' }, ultima: { ...solicitud, estado: 'RECHAZADA', motivoRechazo: 'Foto borrosa del DNI', revisadoEn: ahora } }).uc.miEstado('pac-1');
    expect(r).toMatchObject({ accessLevel: 'N1', request: { status: 'RECHAZADA', rejectionReason: 'Foto borrosa del DNI', reviewedAt: ahora.toISOString() } });
  });

  it('aprobar eleva al titular a N2 y audita', async () => {
    const { uc, tx } = crear();
    await uc.aprobar('sol-1', agente);
    expect(tx.registro.resolverSolicitud).toHaveBeenCalledWith(expect.objectContaining({ estado: 'APROBADA', revisadoPor: 'agente-1' }));
    expect(tx.registro.elevarANivel2).toHaveBeenCalledWith('pac-1', 'agente-1', ahora);
    expect(tx.auditoria.append).toHaveBeenCalled();
  });

  it('rechazar no eleva el nivel', async () => {
    const { uc, tx } = crear();
    await uc.rechazar('sol-1', 'La selfie no muestra el rostro', agente);
    expect(tx.registro.resolverSolicitud).toHaveBeenCalledWith(expect.objectContaining({ estado: 'RECHAZADA', motivo: 'La selfie no muestra el rostro' }));
    expect(tx.registro.elevarANivel2).not.toHaveBeenCalled();
  });

  it('404 si la solicitud no existe y 409 si ya fue resuelta', async () => {
    await expect(crear({ paraActualizar: null }).uc.aprobar('x', agente)).rejects.toMatchObject({ status: 404 });
    await expect(crear({ paraActualizar: { ...solicitud, estado: 'APROBADA' } }).uc.aprobar('sol-1', agente)).rejects.toMatchObject({ status: 409 });
  });
});
