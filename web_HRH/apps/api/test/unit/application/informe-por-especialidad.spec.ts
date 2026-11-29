import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { DiagnosticServiceType } from '@hhrh/contracts';
import { AprobarResultadoUseCase } from '../../../src/modules/diagnostics/application/use-cases/aprobar-resultado.usecase';
import { RechazarResultadoUseCase } from '../../../src/modules/diagnostics/application/use-cases/rechazar-resultado.usecase';
import { ListarBandejaValidacionUseCase } from '../../../src/modules/diagnostics/application/use-cases/listar-bandeja-validacion.usecase';
import { PoliticaInformeDiagnostico } from '../../../src/modules/diagnostics/domain/policies/politica-informe-diagnostico';
import { ResultadoDiagnostico } from '../../../src/modules/diagnostics/domain/entities/resultado-diagnostico';
import type { DiagnosticsRepository } from '../../../src/modules/diagnostics/application/ports/diagnostics.repository';
import type {
  DiagnosticsTransaction,
  DiagnosticsUnitOfWork,
} from '../../../src/modules/diagnostics/application/ports/diagnostics-unit-of-work.port';
import type {
  DisponibilidadRepository,
  DoctorData,
} from '../../../src/modules/appointments/application/ports/disponibilidad.repository';
import type { PacientePort } from '../../../src/modules/identity/application/ports/paciente.port';
import type { Env } from '../../../src/shared/config/env.schema';
import { AppException } from '../../../src/shared/http/app.exception';

const RADIOLOGO: DoctorData = {
  id: 'doc-radio',
  userId: 'user-radio',
  fullName: 'Dr. Radiólogo',
  cmpNumber: 'CMP-11111',
  specialtyId: 'esp-radio',
  specialtyName: 'Radiología',
  specialtyCode: 'RADIOLOGIA',
  active: true,
};

const PATOLOGO: DoctorData = {
  ...RADIOLOGO,
  id: 'doc-pato',
  userId: 'user-pato',
  fullName: 'Dra. Patóloga',
  cmpNumber: 'CMP-22222',
  specialtyId: 'esp-pato',
  specialtyName: 'Patología Clínica',
  specialtyCode: 'PATOLOGIA_CLINICA',
};

const CARDIOLOGO: DoctorData = {
  ...RADIOLOGO,
  id: 'doc-cardio',
  userId: 'user-cardio',
  fullName: 'Dr. Cardiólogo',
  cmpNumber: 'CMP-33333',
  specialtyId: 'esp-cardio',
  specialtyName: 'Cardiología',
  specialtyCode: 'CARD_DEMO',
};

function crearResultado(id: string, tipoServicio: DiagnosticServiceType): ResultadoDiagnostico {
  return new ResultadoDiagnostico({
    id,
    pacienteId: 'paciente-1',
    tipoServicio,
    areaOModalidad: tipoServicio === 'IMAGENES' ? 'Tomografía' : 'Hematología',
    codigoExamen: tipoServicio === 'IMAGENES' ? 'TC-01' : 'HEM-01',
    nombreExamen: tipoServicio === 'IMAGENES' ? 'Tomografía de tórax' : 'Hemograma completo',
    estado: 'PENDIENTE_VALIDACION',
    usuarioCargaId: 'user-tecnologo',
    archivoInforme: {
      claveMinio: `${id}.pdf`,
      nombreArchivo: `${id}.pdf`,
      mimeType: 'application/pdf',
      tamanioBytes: 1024,
      hashSha256: 'a'.repeat(64),
    },
  });
}

function escenario() {
  const db = new Map<string, ResultadoDiagnostico>([
    ['tc-1', crearResultado('tc-1', 'IMAGENES')],
    ['hem-1', crearResultado('hem-1', 'LABORATORIO')],
  ]);
  const medicos = new Map([RADIOLOGO, PATOLOGO, CARDIOLOGO].map((m) => [m.userId, m]));

  const repo = {
    findById: (id: string) => Promise.resolve(db.get(id) ?? null),
    save: (r: ResultadoDiagnostico) => {
      db.set(r.id, r);
      return Promise.resolve();
    },
    findPendingValidation: (servicio?: DiagnosticServiceType) =>
      Promise.resolve(
        [...db.values()].filter(
          (r) => r.estado === 'PENDIENTE_VALIDACION' && (!servicio || r.tipoServicio === servicio),
        ),
      ),
    findAssetsByResultId: () => Promise.resolve([]),
  } as unknown as DiagnosticsRepository;

  const uow: DiagnosticsUnitOfWork = {
    execute: <T>(_id: string, op: (tx: DiagnosticsTransaction) => Promise<T>) =>
      op({
        diagnostics: repo,
        outbox: { enqueue: vi.fn().mockResolvedValue(undefined) },
        auditoria: { append: vi.fn().mockResolvedValue(undefined) },
      } as unknown as DiagnosticsTransaction),
  };

  const dispRepo = {
    findDoctorByUserId: (userId: string) => Promise.resolve(medicos.get(userId) ?? null),
  } as unknown as DisponibilidadRepository;

  const config = {
    get: vi.fn().mockReturnValue('secreto-clinico-de-prueba-32-caracteres!'),
  } as unknown as ConfigService<Env, true>;

  const pacientes = { findById: () => Promise.resolve(null) } as unknown as PacientePort;

  return {
    db,
    aprobar: new AprobarResultadoUseCase(uow, dispRepo, config),
    rechazar: new RechazarResultadoUseCase(uow, dispRepo),
    bandeja: new ListarBandejaValidacionUseCase(repo, pacientes, dispRepo),
  };
}

async function esperar403(promesa: Promise<unknown>, mensaje: RegExp): Promise<void> {
  const error = await promesa.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).getStatus()).toBe(403);
  expect((error as AppException).message).toMatch(mensaje);
}

describe('PoliticaInformeDiagnostico', () => {
  it('asigna imágenes a Radiología y laboratorio a Patología Clínica', () => {
    expect(PoliticaInformeDiagnostico.puedeInformar('RADIOLOGIA', 'IMAGENES')).toBe(true);
    expect(PoliticaInformeDiagnostico.puedeInformar('PATOLOGIA_CLINICA', 'LABORATORIO')).toBe(true);
    expect(PoliticaInformeDiagnostico.puedeInformar('RADIOLOGIA', 'LABORATORIO')).toBe(false);
    expect(PoliticaInformeDiagnostico.puedeInformar('PATOLOGIA_CLINICA', 'IMAGENES')).toBe(false);
  });

  it('no permite informar a otras especialidades ni a médicos sin especialidad', () => {
    expect(PoliticaInformeDiagnostico.puedeInformar('CARD_DEMO', 'IMAGENES')).toBe(false);
    expect(PoliticaInformeDiagnostico.puedeInformar(undefined, 'LABORATORIO')).toBe(false);
    expect(PoliticaInformeDiagnostico.serviciosPermitidos('TRAUMA')).toEqual([]);
  });
});

describe('Informe de estudios según la especialidad del médico', () => {
  it('el radiólogo aprueba una tomografía', async () => {
    const { aprobar } = escenario();
    const res = await aprobar.ejecutar('tc-1', RADIOLOGO.userId, ['VALIDADOR'], '127.0.0.1');
    expect(res.status).toBe('VALIDADO');
  });

  it('el radiólogo no puede aprobar un resultado de laboratorio', async () => {
    const { aprobar, db } = escenario();
    await esperar403(
      aprobar.ejecutar('hem-1', RADIOLOGO.userId, ['VALIDADOR'], '127.0.0.1'),
      /Patología Clínica/,
    );
    expect(db.get('hem-1')?.estado).toBe('PENDIENTE_VALIDACION');
  });

  it('el patólogo clínico no puede devolver una tomografía', async () => {
    const { rechazar, db } = escenario();
    await esperar403(
      rechazar.ejecutar('tc-1', 'Imagen borrosa en cortes basales', PATOLOGO.userId, ['VALIDADOR'], '127.0.0.1'),
      /Radiología/,
    );
    expect(db.get('tc-1')?.estado).toBe('PENDIENTE_VALIDACION');
  });

  it('un cardiólogo con rol MEDICO no puede informar estudios de imágenes', async () => {
    const { aprobar } = escenario();
    await esperar403(
      aprobar.ejecutar('tc-1', CARDIOLOGO.userId, ['MEDICO'], '127.0.0.1'),
      /Radiología/,
    );
  });

  it('la bandeja del radiólogo solo trae imágenes y la del patólogo solo laboratorio', async () => {
    const { bandeja } = escenario();
    const delRadiologo = await bandeja.ejecutar(RADIOLOGO.userId);
    const delPatologo = await bandeja.ejecutar(PATOLOGO.userId);

    expect(delRadiologo.map((r) => r.id)).toEqual(['tc-1']);
    expect(delPatologo.map((r) => r.id)).toEqual(['hem-1']);
  });

  it('la bandeja está vacía para un médico que no informa estudios', async () => {
    const { bandeja } = escenario();
    expect(await bandeja.ejecutar(CARDIOLOGO.userId)).toEqual([]);
  });

  it('rechaza pedir explícitamente la bandeja de otro servicio', async () => {
    const { bandeja } = escenario();
    await esperar403(bandeja.ejecutar(RADIOLOGO.userId, 'LABORATORIO'), /Patología Clínica/);
  });
});
