import { describe, expect, it, vi, beforeEach } from 'vitest';
import { GenerarUrlDescargaUseCase } from '../../../src/modules/diagnostics/application/use-cases/generar-url-descarga.usecase';
import { GenerarEnlaceDescargaAssetUseCase } from '../../../src/modules/diagnostics/application/use-cases/generar-enlace-descarga-asset.usecase';
import { ResultadoDiagnostico } from '../../../src/modules/diagnostics/domain/entities/resultado-diagnostico';
import { EstudioAsset } from '../../../src/modules/diagnostics/domain/entities/estudio-asset';
import { Representacion } from '../../../src/modules/identity/domain/entities/representacion';
import type { DiagnosticsRepository } from '../../../src/modules/diagnostics/application/ports/diagnostics.repository';
import type { StoragePort } from '../../../src/modules/diagnostics/application/ports/storage.port';
import type {
  PacientePort,
  DatosPacienteRepresentacion,
} from '../../../src/modules/identity/application/ports/paciente.port';
import type { RepresentacionRepository } from '../../../src/modules/identity/application/ports/representacion.repository';
import type { AuditoriaServicePort } from '../../../src/modules/identity/application/ports/auditoria.service.port';
import { AppException } from '../../../src/shared/http/app.exception';

describe('GenerarUrlDescargaUseCase & GenerarEnlaceDescargaAssetUseCase — Autorización Rigurosa', () => {
  let useCase: GenerarUrlDescargaUseCase;
  let useCaseAsset: GenerarEnlaceDescargaAssetUseCase;
  let mockDiagnosticsRepo: Partial<DiagnosticsRepository>;
  let mockStorage: Partial<StoragePort>;
  let mockPacientePort: Partial<PacientePort>;
  let mockRepRepo: Partial<RepresentacionRepository>;
  let mockAudit: Partial<AuditoriaServicePort>;

  const pacienteConCuenta: DatosPacienteRepresentacion = {
    id: 'paciente-uuid-1',
    userId: 'user-titular-uuid',
    documentType: 'DNI',
    documentNumber: '12345678',
    firstName: 'Juan',
    lastName: 'Pérez',
    birthDate: new Date('1990-01-01'),
    legalGuardianUserId: null,
  };

  const pacienteSinCuenta: DatosPacienteRepresentacion = {
    id: 'paciente-sin-cuenta-uuid',
    userId: null,
    documentType: 'DNI',
    documentNumber: '87654321',
    firstName: 'Pedrito',
    lastName: 'Pérez',
    birthDate: new Date('2015-01-01'),
    legalGuardianUserId: null,
  };

  const resultadoValidadoLab = new ResultadoDiagnostico({
    id: 'res-lab-1',
    pacienteId: 'paciente-uuid-1',
    tipoServicio: 'LABORATORIO',
    areaOModalidad: 'BIOQUIMICA',
    codigoExamen: 'GLU-01',
    nombreExamen: 'Glucosa Basal',
    estado: 'VALIDADO',
    usuarioCargaId: 'user-tech-1',
    archivoInforme: {
      claveMinio: 'hospital-diagnostics/lab/res-lab-1.pdf',
      nombreArchivo: 'glucosa.pdf',
      mimeType: 'application/pdf',
      tamanioBytes: 1024,
      hashSha256: 'a'.repeat(64),
    },
    validadoEn: new Date(),
    firmaHmac: 'hmac-signature',
  });

  const resultadoValidadoImg = new ResultadoDiagnostico({
    id: 'res-img-1',
    pacienteId: 'paciente-uuid-1',
    tipoServicio: 'IMAGENES',
    areaOModalidad: 'RAYOS_X',
    codigoExamen: 'RX-01',
    nombreExamen: 'Radiografía de Tórax',
    estado: 'VALIDADO',
    usuarioCargaId: 'user-tech-2',
    archivoInforme: {
      claveMinio: 'hospital-diagnostics/img/res-img-1.pdf',
      nombreArchivo: 'rx-torax.pdf',
      mimeType: 'application/pdf',
      tamanioBytes: 2048,
      hashSha256: 'b'.repeat(64),
    },
    validadoEn: new Date(),
    firmaHmac: 'hmac-signature',
  });

  const resultadoPendienteLab = new ResultadoDiagnostico({
    id: 'res-lab-draft',
    pacienteId: 'paciente-uuid-1',
    tipoServicio: 'LABORATORIO',
    areaOModalidad: 'BIOQUIMICA',
    codigoExamen: 'GLU-01',
    nombreExamen: 'Glucosa Basal',
    estado: 'PENDIENTE_VALIDACION',
    usuarioCargaId: 'user-tech-1',
    archivoInforme: {
      claveMinio: 'hospital-diagnostics/lab/res-lab-draft.pdf',
      nombreArchivo: 'glucosa-draft.pdf',
      mimeType: 'application/pdf',
      tamanioBytes: 1024,
      hashSha256: 'c'.repeat(64),
    },
  });

  const assetImg = new EstudioAsset({
    id: 'asset-1',
    resultId: 'res-img-1',
    assetOrder: 1,
    fileKey: 'hospital-diagnostics/img/asset-1.png',
    fileName: 'placa1.png',
    mimeType: 'image/png',
    sizeBytes: 10240,
    hashSha256: 'd'.repeat(64),
  });

  beforeEach(() => {
    mockDiagnosticsRepo = {
      findById: vi.fn(async (id: string) => {
        if (id === 'res-lab-1') return resultadoValidadoLab;
        if (id === 'res-img-1') return resultadoValidadoImg;
        if (id === 'res-lab-draft') return resultadoPendienteLab;
        return null;
      }),
      findAssetsByResultId: vi.fn(async (id: string) => {
        if (id === 'res-img-1') return [assetImg];
        return [];
      }),
    };

    mockStorage = {
      generatePresignedDownloadUrl: vi.fn(async (key: string, ttl: number) => {
        return `https://minio.hospital.pe/${key}?token=presigned&expires=${ttl}`;
      }),
    };

    mockPacientePort = {
      findById: vi.fn(async (id: string) => {
        if (id === 'paciente-uuid-1') return pacienteConCuenta;
        if (id === 'paciente-sin-cuenta-uuid') return pacienteSinCuenta;
        return null;
      }),
    };

    mockRepRepo = {
      findActive: vi.fn(async () => null),
    };

    mockAudit = {
      append: vi.fn(async () => {}),
    };

    useCase = new GenerarUrlDescargaUseCase(
      mockDiagnosticsRepo as DiagnosticsRepository,
      mockStorage as StoragePort,
      mockPacientePort as PacientePort,
      mockRepRepo as RepresentacionRepository,
      mockAudit as AuditoriaServicePort,
    );

    useCaseAsset = new GenerarEnlaceDescargaAssetUseCase(
      mockDiagnosticsRepo as DiagnosticsRepository,
      mockStorage as StoragePort,
      mockPacientePort as PacientePort,
      mockRepRepo as RepresentacionRepository,
      mockAudit as AuditoriaServicePort,
    );
  });

  it('permite la descarga al paciente titular autenticado', async () => {
    const res = await useCase.ejecutar('res-lab-1', 'user-titular-uuid', ['PACIENTE'], '127.0.0.1');

    expect(res.downloadUrl).toContain('hospital-diagnostics/lab/res-lab-1.pdf');
    expect(res.expiresInSeconds).toBe(900);
    expect(mockStorage.generatePresignedDownloadUrl).toHaveBeenCalledTimes(1);
    expect(mockAudit.append).toHaveBeenCalledWith(
      expect.objectContaining({ accion: 'DOWNLOAD_DIAGNOSTIC_REPORT', resultado: 'SUCCESS' }),
    );
  });

  it('deniega la descarga a un paciente ajeno sin llamar a MinIO', async () => {
    await expect(
      useCase.ejecutar('res-lab-1', 'user-intruso-uuid', ['PACIENTE'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    expect(mockStorage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });

  it('permite la descarga a un representante activo con alcance RESULTADOS', async () => {
    const repValida = new Representacion({
      id: 'rep-valida-1',
      pacienteId: 'paciente-uuid-1',
      representanteUsuarioId: 'user-mama-uuid',
      estado: 'ACTIVA',
      alcances: ['RESULTADOS', 'CITAS'],
      iniciaEn: new Date(Date.now() - 3600_000), // Hace 1 hora
      finalizaEn: new Date(Date.now() + 86400_000), // Mañana
      solicitadoPor: 'user-mama-uuid',
      otorgadoPor: 'admin-1',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date(),
      actualizadaEn: new Date(),
    });

    mockRepRepo.findActive = vi.fn(async () => repValida);

    const res = await useCase.ejecutar('res-lab-1', 'user-mama-uuid', ['REPRESENTANTE'], '127.0.0.1');
    expect(res.downloadUrl).toContain('hospital-diagnostics/lab/res-lab-1.pdf');
    expect(mockStorage.generatePresignedDownloadUrl).toHaveBeenCalledTimes(1);
  });

  it('deniega la descarga si el representante tiene representación vencida', async () => {
    const repVencida = new Representacion({
      id: 'rep-vencida',
      pacienteId: 'paciente-uuid-1',
      representanteUsuarioId: 'user-mama-uuid',
      estado: 'ACTIVA',
      alcances: ['RESULTADOS'],
      iniciaEn: new Date(Date.now() - 86400_000 * 10),
      finalizaEn: new Date(Date.now() - 3600_000), // Venció hace 1 hora
      solicitadoPor: 'user-mama-uuid',
      otorgadoPor: 'admin-1',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date(),
      actualizadaEn: new Date(),
    });

    mockRepRepo.findActive = vi.fn(async () => repVencida);

    await expect(
      useCase.ejecutar('res-lab-1', 'user-mama-uuid', ['REPRESENTANTE'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    expect(mockStorage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });

  it('deniega la descarga si el representante tiene representación con fecha de inicio futura', async () => {
    const repFutura = new Representacion({
      id: 'rep-futura',
      pacienteId: 'paciente-uuid-1',
      representanteUsuarioId: 'user-mama-uuid',
      estado: 'ACTIVA',
      alcances: ['RESULTADOS'],
      iniciaEn: new Date(Date.now() + 86400_000), // Inicia mañana
      finalizaEn: new Date(Date.now() + 86400_000 * 30),
      solicitadoPor: 'user-mama-uuid',
      otorgadoPor: 'admin-1',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date(),
      actualizadaEn: new Date(),
    });

    mockRepRepo.findActive = vi.fn(async () => repFutura);

    await expect(
      useCase.ejecutar('res-lab-1', 'user-mama-uuid', ['REPRESENTANTE'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    expect(mockStorage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });

  it('deniega la descarga si el representante no tiene alcance RESULTADOS (solo CITAS)', async () => {
    const repSinResultados = new Representacion({
      id: 'rep-solo-citas',
      pacienteId: 'paciente-uuid-1',
      representanteUsuarioId: 'user-mama-uuid',
      estado: 'ACTIVA',
      alcances: ['CITAS'], // Sin RESULTADOS
      iniciaEn: new Date(Date.now() - 3600_000),
      finalizaEn: new Date(Date.now() + 86400_000),
      solicitadoPor: 'user-mama-uuid',
      otorgadoPor: 'admin-1',
      revocadoPor: null,
      revocadaEn: null,
      motivoRechazo: null,
      creadaEn: new Date(),
      actualizadaEn: new Date(),
    });

    mockRepRepo.findActive = vi.fn(async () => repSinResultados);

    await expect(
      useCase.ejecutar('res-lab-1', 'user-mama-uuid', ['REPRESENTANTE'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    expect(mockStorage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });

  it('NUNCA concede titularidad a un actor cuando el paciente no tiene cuenta asociada (userId === null)', async () => {
    const resSinCuenta = new ResultadoDiagnostico({
      id: 'res-sin-cuenta',
      pacienteId: 'paciente-sin-cuenta-uuid',
      tipoServicio: 'LABORATORIO',
      areaOModalidad: 'BIOQUIMICA',
      codigoExamen: 'GLU-01',
      nombreExamen: 'Glucosa Basal',
      estado: 'VALIDADO',
      usuarioCargaId: 'user-tech-1',
      archivoInforme: {
        claveMinio: 'hospital-diagnostics/lab/res-sin-cuenta.pdf',
        nombreArchivo: 'glucosa.pdf',
        mimeType: 'application/pdf',
        tamanioBytes: 1024,
        hashSha256: 'a'.repeat(64),
      },
    });

    mockDiagnosticsRepo.findById = vi.fn(async () => resSinCuenta);

    await expect(
      useCase.ejecutar('res-sin-cuenta', 'user-cualquiera-uuid', ['PACIENTE'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    expect(mockStorage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });

  it('deniega la descarga al paciente o representante si el estudio aún está en PENDIENTE_VALIDACION', async () => {
    await expect(
      useCase.ejecutar('res-lab-draft', 'user-titular-uuid', ['PACIENTE'], '127.0.0.1'),
    ).rejects.toThrow('El informe clínico aún se encuentra en proceso de validación');

    expect(mockStorage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });

  it('permite descarga a personal clínico según su servicio y deniega a administradores y admisión', async () => {
    // LABORATORIO sobre estudio de laboratorio -> permitido
    const resLab = await useCase.ejecutar('res-lab-1', 'user-lab-1', ['LABORATORIO'], '127.0.0.1');
    expect(resLab.downloadUrl).toBeDefined();

    // LABORATORIO sobre estudio de imágenes -> denegado
    await expect(
      useCase.ejecutar('res-img-1', 'user-lab-1', ['LABORATORIO'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    // IMAGENES sobre estudio de imágenes -> permitido
    const resImg = await useCase.ejecutar('res-img-1', 'user-img-1', ['IMAGENES'], '127.0.0.1');
    expect(resImg.downloadUrl).toBeDefined();

    // IMAGENES sobre estudio de laboratorio -> denegado
    await expect(
      useCase.ejecutar('res-lab-1', 'user-img-1', ['IMAGENES'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    // MEDICO / VALIDADOR -> permitido en ambos
    const resMed = await useCase.ejecutar('res-lab-1', 'user-med-1', ['MEDICO'], '127.0.0.1');
    expect(resMed.downloadUrl).toBeDefined();

    // ADMINISTRADOR -> denegado (sin acceso asistencial a datos de salud)
    await expect(
      useCase.ejecutar('res-lab-1', 'user-admin-1', ['ADMINISTRADOR'], '127.0.0.1'),
    ).rejects.toThrow(AppException);

    // AGENTE_ADMISION -> denegado (sin acceso a informes clínicos)
    await expect(
      useCase.ejecutar('res-lab-1', 'user-adm-1', ['AGENTE_ADMISION'], '127.0.0.1'),
    ).rejects.toThrow(AppException);
  });

  it('descarga de assets de imagen verifica la misma política y devuelve URL prefirmada del asset', async () => {
    const resAsset = await useCaseAsset.ejecutar(
      'res-img-1',
      'asset-1',
      'user-titular-uuid',
      ['PACIENTE'],
      '127.0.0.1',
    );

    expect(resAsset.downloadUrl).toContain('hospital-diagnostics/img/asset-1.png');
    expect(resAsset.assetId).toBe('asset-1');
    expect(resAsset.expiresInSeconds).toBe(900);
  });

  it('descarga de assets deniega si el asset no pertenece al estudio', async () => {
    await expect(
      useCaseAsset.ejecutar(
        'res-img-1',
        'asset-inexistente',
        'user-titular-uuid',
        ['PACIENTE'],
        '127.0.0.1',
      ),
    ).rejects.toThrow('La imagen radiológica solicitada no existe');
  });
  it.each([
    [null, new Date(Date.now() + 86400000)],
    [new Date(Date.now() - 86400000), null],
    [null, null],
    [new Date('invalid'), new Date(Date.now() + 86400000)],
  ])('deniega informe y asset con vigencia incompleta o inválida', async (iniciaEn, finalizaEn) => {
    const rep = new Representacion({ id: 'rep-incompleta', pacienteId: 'paciente-uuid-1',
      representanteUsuarioId: 'representante', estado: 'ACTIVA', alcances: ['RESULTADOS'],
      iniciaEn, finalizaEn, solicitadoPor: null, otorgadoPor: null, revocadoPor: null,
      revocadaEn: null, motivoRechazo: null, creadaEn: new Date(), actualizadaEn: new Date() });
    mockRepRepo.findActive = vi.fn().mockResolvedValue(rep);
    await expect(useCase.ejecutar('res-lab-1', 'representante', ['REPRESENTANTE'], '127.0.0.1'))
      .rejects.toBeInstanceOf(AppException);
    await expect(useCaseAsset.ejecutar('res-img-1', 'asset-1', 'representante', ['REPRESENTANTE'], '127.0.0.1'))
      .rejects.toBeInstanceOf(AppException);
    expect(mockStorage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });

});
