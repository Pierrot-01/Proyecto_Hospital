import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CargarResultadoLaboratorioUseCase } from '../../../src/modules/diagnostics/application/use-cases/cargar-resultado-laboratorio.usecase';
import { CargarEstudioImagenesUseCase } from '../../../src/modules/diagnostics/application/use-cases/cargar-estudio-imagenes.usecase';
import { RectificarResultadoDiagnosticoUseCase } from '../../../src/modules/diagnostics/application/use-cases/rectificar-resultado.usecase';
import { AprobarResultadoUseCase } from '../../../src/modules/diagnostics/application/use-cases/aprobar-resultado.usecase';
import { RechazarResultadoUseCase } from '../../../src/modules/diagnostics/application/use-cases/rechazar-resultado.usecase';
import { ListarBandejaValidacionUseCase } from '../../../src/modules/diagnostics/application/use-cases/listar-bandeja-validacion.usecase';
import { ListarResultadosPacienteUseCase } from '../../../src/modules/diagnostics/application/use-cases/listar-resultados-paciente.usecase';
import { GenerarUrlDescargaUseCase } from '../../../src/modules/diagnostics/application/use-cases/generar-url-descarga.usecase';
import { ResultadoDiagnostico } from '../../../src/modules/diagnostics/domain/entities/resultado-diagnostico';
import type { DiagnosticsRepository } from '../../../src/modules/diagnostics/application/ports/diagnostics.repository';
import type {
  DiagnosticsTransaction,
  DiagnosticsUnitOfWork,
} from '../../../src/modules/diagnostics/application/ports/diagnostics-unit-of-work.port';
import type { StoragePort } from '../../../src/modules/diagnostics/application/ports/storage.port';
import type {
  PacientePort,
  DatosPacienteRepresentacion,
} from '../../../src/modules/identity/application/ports/paciente.port';
import type { DisponibilidadRepository } from '../../../src/modules/appointments/application/ports/disponibilidad.repository';
import type { OutboxRepository } from '../../../src/modules/identity/application/ports/outbox.repository';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../../src/shared/config/env.schema';
import { AppException, ERRORES } from '../../../src/shared/http/app.exception';

describe('Diagnostics Application Use Cases (con DiagnosticsUnitOfWork obligatoria)', () => {
  let dbResultados: Map<string, ResultadoDiagnostico>;
  const auditMock = { append: vi.fn().mockResolvedValue(undefined) };
  const outboxMock: Pick<OutboxRepository, 'enqueue'> = {
    enqueue: vi.fn().mockResolvedValue(undefined),
  };
  const storageMock: StoragePort = {
    uploadFile: vi.fn().mockResolvedValue(undefined),
    deleteFile: vi.fn().mockResolvedValue(undefined),
    generatePresignedDownloadUrl: vi
      .fn()
      .mockResolvedValue('https://minio.hospital.pe/download-signed-url'),
  };

  const pacienteMock: DatosPacienteRepresentacion = {
    id: 'paciente-uuid-1',
    userId: 'user-paciente-1',
    documentType: 'DNI',
    documentNumber: '12345678',
    firstName: 'Rosa',
    lastName: 'Flores García',
    birthDate: new Date('1990-01-01'),
    legalGuardianUserId: null,
  };

  const pacientePortMock: Partial<PacientePort> = {
    findByDocumentNumber(doc) {
      if (doc === '12345678') return Promise.resolve(pacienteMock);
      return Promise.resolve(null);
    },
    findById(id) {
      if (id === pacienteMock.id) return Promise.resolve(pacienteMock);
      return Promise.resolve(null);
    },
  };

  const dispRepoMock: Partial<DisponibilidadRepository> = {
    findDoctorByUserId(userId) {
      return Promise.resolve({
        id: 'doc-uuid-1',
        userId,
        fullName: 'Dr. Jhony Mendoza',
        cmpNumber: 'CMP-45812',
        specialtyId: 'spec-1',
        specialtyName: 'Patología Clínica',
        specialtyCode: 'PATOLOGIA_CLINICA',
      });
    },
  };

  const fakeRepo: DiagnosticsRepository = {
    save(resultado, expectedPreviousVersion) {
      const previo = dbResultados.get(resultado.id);
      if (previo) {
        if (previo.estado === 'VALIDADO') {
          return Promise.reject(
            new AppException(ERRORES.CONFLICT, 409, 'Estudio inmutable en estado VALIDADO.'),
          );
        }
        if (expectedPreviousVersion !== undefined && previo.version !== expectedPreviousVersion) {
          return Promise.reject(
            new AppException(ERRORES.CONFLICT, 409, 'Conflicto de versión concurrente.'),
          );
        }
      }
      // Guardar copia desacoplada para simular rollback transaccional fielmente
      dbResultados.set(resultado.id, new ResultadoDiagnostico(resultado.toJSON()));
      return Promise.resolve();
    },
    findById(id) {
      const r = dbResultados.get(id);
      return Promise.resolve(r ? new ResultadoDiagnostico(r.toJSON()) : null);
    },
    findByPatientId(patientId) {
      return Promise.resolve(
        Array.from(dbResultados.values())
          .filter((r) => r.pacienteId === patientId)
          .map((r) => new ResultadoDiagnostico(r.toJSON())),
      );
    },
    findPendingValidation() {
      return Promise.resolve(
        Array.from(dbResultados.values())
          .filter((r) => r.estado === 'PENDIENTE_VALIDACION')
          .map((r) => new ResultadoDiagnostico(r.toJSON())),
      );
    },
    findByServiceType(serviceType, filter) {
      return Promise.resolve(
        Array.from(dbResultados.values())
          .filter(
            (r) =>
              r.tipoServicio === serviceType &&
              (!filter?.status || r.estado === filter.status) &&
              (!filter?.patientId || r.pacienteId === filter.patientId),
          )
          .map((r) => new ResultadoDiagnostico(r.toJSON())),
      );
    },
    saveAssets() {
      return Promise.resolve();
    },
    replaceAssets() {
      return Promise.resolve();
    },
    findAssetsByResultId() {
      return Promise.resolve([]);
    },
  };

  let uowCalls = 0;
  const unitOfWorkMock: DiagnosticsUnitOfWork = {
    async execute<T>(_resultId: string, operation: (tx: DiagnosticsTransaction) => Promise<T>): Promise<T> {
      uowCalls += 1;
      const snapshot = new Map<string, ResultadoDiagnostico>();
      for (const [k, v] of dbResultados.entries()) {
        snapshot.set(k, new ResultadoDiagnostico(v.toJSON()));
      }
      try {
        return await operation({
          diagnostics: fakeRepo,
          outbox: outboxMock,
          auditoria: auditMock,
        });
      } catch (error) {
        dbResultados = snapshot;
        throw error;
      }
    },
  };

  beforeEach(() => {
    dbResultados = new Map();
    uowCalls = 0;
    vi.clearAllMocks();
    vi.mocked(storageMock.uploadFile).mockResolvedValue(undefined);
    vi.mocked(storageMock.deleteFile).mockResolvedValue(undefined);
    vi.mocked(auditMock.append).mockResolvedValue(undefined);
    vi.mocked(outboxMock.enqueue).mockResolvedValue(undefined);
  });

  describe('CargarResultadoLaboratorioUseCase & CargarEstudioImagenesUseCase', () => {
    it('debe registrar el informe en MinIO y PostgreSQL dentro de DiagnosticsUnitOfWork con versión inicial 1', async () => {
      const useCase = new CargarResultadoLaboratorioUseCase(
        unitOfWorkMock,
        storageMock,
        pacientePortMock as PacientePort,
      );

      const pdfBuffer = Buffer.from('%PDF-1.4 Mock Lab Content');
      const res = await useCase.ejecutar(
        {
          patientDocument: '12345678',
          area: 'Bioquímica',
          examCode: 'BIO-GLU-01',
          examName: 'Glucosa Basal',
        },
        pdfBuffer,
        'glucosa.pdf',
        'user-lab-1',
        '192.168.1.50',
      );

      expect(res.id).toBeDefined();
      expect(res.status).toBe('PENDIENTE_VALIDACION');
      expect(res.version).toBe(1);
      expect(res.hashSha256).toHaveLength(64);
      expect(uowCalls).toBe(1);
      expect(storageMock.uploadFile).toHaveBeenCalledTimes(1);
      expect(auditMock.append).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoEvento: 'LAB_RESULT_UPLOADED',
          recursoTipo: 'REPORT',
        }),
      );

      const guardado = dbResultados.get(res.id);
      expect(guardado?.estado).toBe('PENDIENTE_VALIDACION');
    });

    it('debe revertir la transacción y eliminar el archivo de MinIO si falla la auditoría tras subir el PDF', async () => {
      vi.mocked(auditMock.append).mockRejectedValueOnce(new Error('DB Audit Failure'));

      const useCase = new CargarResultadoLaboratorioUseCase(
        unitOfWorkMock,
        storageMock,
        pacientePortMock as PacientePort,
      );

      await expect(
        useCase.ejecutar(
          {
            patientDocument: '12345678',
            area: 'Bioquímica',
            examCode: 'BIO-GLU-01',
            examName: 'Glucosa Basal',
          },
          Buffer.from('%PDF-1.4 Lab Content'),
          'glucosa.pdf',
          'user-lab-1',
          '192.168.1.50',
        ),
      ).rejects.toThrow('DB Audit Failure');

      expect(dbResultados.size).toBe(0);
      expect(storageMock.uploadFile).toHaveBeenCalledTimes(1);
      expect(storageMock.deleteFile).toHaveBeenCalledTimes(1);
    });

    it('debe limpiar en MinIO el informe y las imágenes previas sin abrir transacción DB si falla la segunda imagen', async () => {
      vi.mocked(storageMock.uploadFile)
        .mockResolvedValueOnce(undefined) // report.pdf OK
        .mockResolvedValueOnce(undefined) // asset-1.png OK
        .mockRejectedValueOnce(new Error('MinIO S3 Network Drop')); // asset-2.jpg FAIL

      const useCase = new CargarEstudioImagenesUseCase(
        unitOfWorkMock,
        storageMock,
        pacientePortMock as PacientePort,
      );

      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

      await expect(
        useCase.ejecutar(
          {
            patientDocument: '12345678',
            modality: 'RAYOS_X',
            studyCode: 'RX-01',
            studyName: 'Radiografía de Tórax',
          },
          Buffer.from('%PDF-1.4 Radiology'),
          'rx.pdf',
          [
            { buffer: png, fileName: '1.png', mimeType: 'image/png' },
            { buffer: jpg, fileName: '2.jpg', mimeType: 'image/jpeg' },
          ],
          'user-img-1',
          '192.168.1.60',
        ),
      ).rejects.toThrow('MinIO S3 Network Drop');

      expect(uowCalls).toBe(0);
      expect(storageMock.deleteFile).toHaveBeenCalledTimes(2);
      expect(dbResultados.size).toBe(0);
      expect(auditMock.append).not.toHaveBeenCalled();
    });
  });

  describe('AprobarResultadoUseCase, RechazarResultadoUseCase & RectificarResultadoDiagnosticoUseCase', () => {
    it('debe aprobar el informe, estampar firma HMAC y encolar notificación Outbox en DiagnosticsUnitOfWork', async () => {
      const resultadoInicial = new ResultadoDiagnostico({
        id: 'res-1',
        pacienteId: pacienteMock.id,
        tipoServicio: 'LABORATORIO',
        areaOModalidad: 'Hematología',
        codigoExamen: 'HEM-01',
        nombreExamen: 'Perfil Lipídico',
        estado: 'PENDIENTE_VALIDACION',
        usuarioCargaId: 'user-lab-1',
        archivoInforme: {
          claveMinio: 'lab/p1/r1.pdf',
          nombreArchivo: 'perfil.pdf',
          mimeType: 'application/pdf',
          tamanioBytes: 2048,
          hashSha256: 'a'.repeat(64),
        },
      });
      dbResultados.set('res-1', resultadoInicial);

      const configMock = {
        get: vi.fn().mockReturnValue('mock-clinical-hmac-secret-32-chars-ok!'),
      } as unknown as ConfigService<Env, true>;

      const useCase = new AprobarResultadoUseCase(
        unitOfWorkMock,
        dispRepoMock as DisponibilidadRepository,
        configMock,
      );

      const aprobado = await useCase.ejecutar(
        'res-1',
        'user-medico-1',
        ['VALIDADOR'],
        '192.168.1.1',
        1,
      );

      expect(uowCalls).toBe(1);
      expect(aprobado.status).toBe('VALIDADO');
      expect(aprobado.version).toBe(2);
      expect(aprobado.canDownload).toBe(true);
      expect(aprobado.doctorCmp).toBe('CMP-45812');
      expect(outboxMock.enqueue).toHaveBeenCalledWith(
        'DIAGNOSTIC_RESULT_PUBLISHED',
        expect.objectContaining({
          resultId: 'res-1',
          patientId: pacienteMock.id,
        }),
      );
      expect(auditMock.append).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoEvento: 'CLINICAL_REPORT_APPROVED',
        }),
      );
    });

    it('debe rechazar la aprobación si el médico no existe o no tiene colegiatura médica (CMP)', async () => {
      const resultadoInicial = new ResultadoDiagnostico({
        id: 'res-sin-medico',
        pacienteId: pacienteMock.id,
        tipoServicio: 'LABORATORIO',
        areaOModalidad: 'Hematología',
        codigoExamen: 'HEM-01',
        nombreExamen: 'Perfil Lipídico',
        estado: 'PENDIENTE_VALIDACION',
        usuarioCargaId: 'user-lab-1',
        archivoInforme: {
          claveMinio: 'lab/p1/r-sin-med.pdf',
          nombreArchivo: 'perfil.pdf',
          mimeType: 'application/pdf',
          tamanioBytes: 2048,
          hashSha256: 'a'.repeat(64),
        },
      });
      dbResultados.set('res-sin-medico', resultadoInicial);

      const configMock = {
        get: vi.fn().mockReturnValue('mock-clinical-hmac-secret-32-chars-ok!'),
      } as unknown as ConfigService<Env, true>;

      const dispRepoSinMedico: Partial<DisponibilidadRepository> = {
        findDoctorByUserId() {
          return Promise.resolve(null);
        },
      };

      const useCase = new AprobarResultadoUseCase(
        unitOfWorkMock,
        dispRepoSinMedico as DisponibilidadRepository,
        configMock,
      );

      await expect(
        useCase.ejecutar('res-sin-medico', 'user-no-doctor', ['VALIDADOR'], '192.168.1.1'),
      ).rejects.toThrow('El profesional no cuenta con colegiatura médica (CMP) activa');
      expect(uowCalls).toBe(0);
    });

    it('debe rechazar el informe resolviendo el ID de médico colegiado dentro de DiagnosticsUnitOfWork', async () => {
      const resultadoInicial = new ResultadoDiagnostico({
        id: 'res-2',
        pacienteId: pacienteMock.id,
        tipoServicio: 'LABORATORIO',
        areaOModalidad: 'Hematología',
        codigoExamen: 'HEM-01',
        nombreExamen: 'Perfil Lipídico',
        estado: 'PENDIENTE_VALIDACION',
        usuarioCargaId: 'user-lab-1',
        archivoInforme: {
          claveMinio: 'lab/p1/r2.pdf',
          nombreArchivo: 'perfil.pdf',
          mimeType: 'application/pdf',
          tamanioBytes: 2048,
          hashSha256: 'a'.repeat(64),
        },
      });
      dbResultados.set('res-2', resultadoInicial);

      const useCase = new RechazarResultadoUseCase(
        unitOfWorkMock,
        dispRepoMock as DisponibilidadRepository,
      );

      const rechazado = await useCase.ejecutar(
        'res-2',
        'Muestra insuficiente para realizar la contraprueba requerida',
        'user-medico-1',
        ['VALIDADOR'],
        '192.168.1.1',
        1,
      );

      expect(uowCalls).toBe(1);
      expect(rechazado.status).toBe('RECHAZADO');
      expect(rechazado.version).toBe(2);
      expect(rechazado.rejectionReason).toContain('Muestra insuficiente');
      expect(rechazado.doctorCmp).toBe('CMP-45812');
      expect(dbResultados.get('res-2')?.medicoValidadorId).toBe('doc-uuid-1');
      expect(auditMock.append).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoEvento: 'CLINICAL_REPORT_REJECTED',
        }),
      );
    });

    it('debe rectificar con clave única por operación, rechazar expectedVersion obsoleta con 409 y bloquear un estudio VALIDADO', async () => {
      const resultadoObservado = new ResultadoDiagnostico({
        id: 'res-obs-1',
        pacienteId: pacienteMock.id,
        tipoServicio: 'LABORATORIO',
        areaOModalidad: 'Bioquímica',
        codigoExamen: 'GLU-01',
        nombreExamen: 'Glucosa Basal',
        estado: 'RECHAZADO',
        version: 2,
        usuarioCargaId: 'user-lab-1',
        motivoRechazo: 'Error de transcripción en cabecera',
        archivoInforme: {
          claveMinio: 'lab/p1/robs-inicial.pdf',
          nombreArchivo: 'glucosa-v1.pdf',
          mimeType: 'application/pdf',
          tamanioBytes: 1024,
          hashSha256: 'a'.repeat(64),
        },
      });
      dbResultados.set('res-obs-1', resultadoObservado);

      const rectificarUseCase = new RectificarResultadoDiagnosticoUseCase(
        unitOfWorkMock,
        fakeRepo,
        storageMock,
      );

      // Versión esperada incorrecta -> 409 sin tocar MinIO
      await expect(
        rectificarUseCase.ejecutar({
          resultId: 'res-obs-1',
          expectedServiceType: 'LABORATORIO',
          expectedVersion: 1,
          reportPdfBuffer: Buffer.from('%PDF-1.4 Stale Attempt'),
          reportFileName: 'stale.pdf',
          actorUserId: 'user-lab-1',
          actorRoles: ['LABORATORIO'],
          ipOrigin: '192.168.1.50',
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(storageMock.uploadFile).not.toHaveBeenCalled();

      // Versión esperada vigente (2) -> actualiza a versión 3 con clave única UUID y limpia borrador sustituido
      const rectificado = await rectificarUseCase.ejecutar({
        resultId: 'res-obs-1',
        expectedServiceType: 'LABORATORIO',
        expectedVersion: 2,
        reportPdfBuffer: Buffer.from('%PDF-1.4 Corrected Lab Content'),
        reportFileName: 'glucosa-v2.pdf',
        actorUserId: 'user-lab-1',
        actorRoles: ['LABORATORIO'],
        ipOrigin: '192.168.1.50',
      });

      expect(rectificado.status).toBe('PENDIENTE_VALIDACION');
      expect(rectificado.version).toBe(3);
      const claveNuevaSubida = vi.mocked(storageMock.uploadFile).mock.calls[0]?.[0];
      expect(claveNuevaSubida).toMatch(/^lab\/paciente-uuid-1\/res-obs-1\/[0-9a-f-]+-report\.pdf$/);
      expect(storageMock.deleteFile).toHaveBeenCalledWith('lab/p1/robs-inicial.pdf');

      // Una vez validado, cualquier intento de rectificación arroja 409 sin tocar MinIO
      const validado = dbResultados.get('res-obs-1')!;
      validado.validar('doc-uuid-1', 'CMP-45812', 'mock-clinical-hmac-secret-32-chars-ok!');
      dbResultados.set('res-obs-1', validado);
      vi.clearAllMocks();

      await expect(
        rectificarUseCase.ejecutar({
          resultId: 'res-obs-1',
          expectedServiceType: 'LABORATORIO',
          expectedVersion: validado.version,
          reportPdfBuffer: Buffer.from('%PDF-1.4 Illegal Tamper'),
          reportFileName: 'tamper.pdf',
          actorUserId: 'user-lab-1',
          actorRoles: ['LABORATORIO'],
          ipOrigin: '192.168.1.50',
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(storageMock.uploadFile).not.toHaveBeenCalled();
    });

    it('separa compensación pre-commit de limpieza post-commit: fallos en findById, findAssetsByResultId o deleteFile tras el commit nunca borran el archivo nuevo confirmado', async () => {
      const crearSemilla = (id: string, claveInicial: string): void => {
        dbResultados.set(
          id,
          new ResultadoDiagnostico({
            id,
            pacienteId: pacienteMock.id,
            tipoServicio: 'LABORATORIO',
            areaOModalidad: 'Bioquímica',
            codigoExamen: 'GLU-01',
            nombreExamen: 'Glucosa Basal',
            estado: 'PENDIENTE_VALIDACION',
            version: 1,
            usuarioCargaId: 'user-lab-1',
            archivoInforme: {
              claveMinio: claveInicial,
              nombreArchivo: 'inicial.pdf',
              mimeType: 'application/pdf',
              tamanioBytes: 1024,
              hashSha256: 'a'.repeat(64),
            },
          }),
        );
      };

      // A. Fallo en findById después del commit
      crearSemilla('res-post-a', 'lab/p1/old-a.pdf');
      let llamadasFindById = 0;
      const readRepoFallaFindByIdPostCommit = {
        findById: vi.fn((id: string) => {
          llamadasFindById += 1;
          if (llamadasFindById === 1) return fakeRepo.findById(id);
          return Promise.reject(new Error('DB read timeout in post-commit findById'));
        }),
        findAssetsByResultId: vi.fn(() => Promise.resolve([])),
      };

      const ucA = new RectificarResultadoDiagnosticoUseCase(
        unitOfWorkMock,
        readRepoFallaFindByIdPostCommit,
        storageMock,
      );
      const resA = await ucA.ejecutar({
        resultId: 'res-post-a',
        expectedServiceType: 'LABORATORIO',
        expectedVersion: 1,
        reportPdfBuffer: Buffer.from('%PDF-1.4 Nuevo A'),
        reportFileName: 'nuevo-a.pdf',
        actorUserId: 'user-lab-1',
        actorRoles: ['LABORATORIO'],
        ipOrigin: '127.0.0.1',
      });
      expect(resA.version).toBe(2);
      expect(dbResultados.get('res-post-a')?.version).toBe(2);
      expect(storageMock.deleteFile).not.toHaveBeenCalled();

      // B. Fallo en findAssetsByResultId después del commit
      vi.clearAllMocks();
      crearSemilla('res-post-b', 'lab/p1/old-b.pdf');
      const readRepoFallaAssetsPostCommit = {
        findById: (id: string) => fakeRepo.findById(id),
        findAssetsByResultId: vi.fn(() =>
          Promise.reject(new Error('DB read timeout in post-commit findAssetsByResultId')),
        ),
      };
      const ucB = new RectificarResultadoDiagnosticoUseCase(
        unitOfWorkMock,
        readRepoFallaAssetsPostCommit,
        storageMock,
      );
      const resB = await ucB.ejecutar({
        resultId: 'res-post-b',
        expectedServiceType: 'LABORATORIO',
        expectedVersion: 1,
        reportPdfBuffer: Buffer.from('%PDF-1.4 Nuevo B'),
        reportFileName: 'nuevo-b.pdf',
        actorUserId: 'user-lab-1',
        actorRoles: ['LABORATORIO'],
        ipOrigin: '127.0.0.1',
      });
      expect(resB.version).toBe(2);
      expect(dbResultados.get('res-post-b')?.version).toBe(2);
      expect(storageMock.deleteFile).not.toHaveBeenCalled();

      // C. Fallo al eliminar borrador anterior sustituido después del commit
      vi.clearAllMocks();
      crearSemilla('res-post-c', 'lab/p1/old-c.pdf');
      vi.mocked(storageMock.deleteFile).mockRejectedValueOnce(new Error('MinIO S3 delete timeout'));
      const ucC = new RectificarResultadoDiagnosticoUseCase(unitOfWorkMock, fakeRepo, storageMock);
      const resC = await ucC.ejecutar({
        resultId: 'res-post-c',
        expectedServiceType: 'LABORATORIO',
        expectedVersion: 1,
        reportPdfBuffer: Buffer.from('%PDF-1.4 Nuevo C'),
        reportFileName: 'nuevo-c.pdf',
        actorUserId: 'user-lab-1',
        actorRoles: ['LABORATORIO'],
        ipOrigin: '127.0.0.1',
      });
      const claveNuevaC = vi.mocked(storageMock.uploadFile).mock.calls[0]?.[0];
      expect(resC.version).toBe(2);
      expect(dbResultados.get('res-post-c')?.archivoInforme.claveMinio).toBe(claveNuevaC);
      expect(storageMock.deleteFile).toHaveBeenCalledTimes(1);
      expect(storageMock.deleteFile).toHaveBeenCalledWith('lab/p1/old-c.pdf');
      expect(storageMock.deleteFile).not.toHaveBeenCalledWith(claveNuevaC);

      // D. Fallo dentro de la transacción antes del commit -> compensa solo el archivo nuevo y conserva el anterior
      vi.clearAllMocks();
      crearSemilla('res-pre-d', 'lab/p1/old-d.pdf');
      vi.mocked(auditMock.append).mockRejectedValueOnce(new Error('Audit append failure pre-commit'));
      const ucD = new RectificarResultadoDiagnosticoUseCase(unitOfWorkMock, fakeRepo, storageMock);
      await expect(
        ucD.ejecutar({
          resultId: 'res-pre-d',
          expectedServiceType: 'LABORATORIO',
          expectedVersion: 1,
          reportPdfBuffer: Buffer.from('%PDF-1.4 Intento Fallido D'),
          reportFileName: 'fallido-d.pdf',
          actorUserId: 'user-lab-1',
          actorRoles: ['LABORATORIO'],
          ipOrigin: '127.0.0.1',
        }),
      ).rejects.toThrow('Audit append failure pre-commit');
      const claveFallidaD = vi.mocked(storageMock.uploadFile).mock.calls[0]?.[0];
      expect(dbResultados.get('res-pre-d')?.version).toBe(1);
      expect(dbResultados.get('res-pre-d')?.archivoInforme.claveMinio).toBe('lab/p1/old-d.pdf');
      expect(storageMock.deleteFile).toHaveBeenCalledTimes(1);
      expect(storageMock.deleteFile).toHaveBeenCalledWith(claveFallidaD);
      expect(storageMock.deleteFile).not.toHaveBeenCalledWith('lab/p1/old-d.pdf');
    });
  });

  describe('GenerarUrlDescargaUseCase', () => {
    it('debe emitir URL prefirmada de 900s para resultado VALIDADO y registrar auditoría', async () => {
      const resultadoValidado = new ResultadoDiagnostico({
        id: 'res-val-1',
        pacienteId: pacienteMock.id,
        tipoServicio: 'LABORATORIO',
        areaOModalidad: 'Hematología',
        codigoExamen: 'HEM-01',
        nombreExamen: 'Perfil Lipídico',
        estado: 'VALIDADO',
        usuarioCargaId: 'user-lab-1',
        archivoInforme: {
          claveMinio: 'lab/p1/rval.pdf',
          nombreArchivo: 'perfil.pdf',
          mimeType: 'application/pdf',
          tamanioBytes: 2048,
          hashSha256: 'b'.repeat(64),
        },
      });
      dbResultados.set('res-val-1', resultadoValidado);

      const mockRepRepo = {
        findActive: vi.fn().mockResolvedValue(null),
      };

      const useCase = new GenerarUrlDescargaUseCase(
        fakeRepo,
        storageMock,
        pacientePortMock as PacientePort,
        mockRepRepo as never,
        auditMock,
      );

      const res = await useCase.ejecutar(
        'res-val-1',
        pacienteMock.userId!,
        ['PACIENTE'],
        '192.168.1.10',
        'Mozilla/5.0',
      );

      expect(res.downloadUrl).toBe('https://minio.hospital.pe/download-signed-url');
      expect(res.expiresInSeconds).toBe(900);
      expect(auditMock.append).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoEvento: 'CLINICAL_DATA_DOWNLOAD',
          recursoId: 'res-val-1',
        }),
      );
    });

    it('debe rechazar la descarga con 403 Forbidden si el resultado se encuentra en PENDIENTE_VALIDACION', async () => {
      const resultadoPendiente = new ResultadoDiagnostico({
        id: 'res-pend-1',
        pacienteId: pacienteMock.id,
        tipoServicio: 'LABORATORIO',
        areaOModalidad: 'Hematología',
        codigoExamen: 'HEM-01',
        nombreExamen: 'Perfil Lipídico',
        estado: 'PENDIENTE_VALIDACION',
        usuarioCargaId: 'user-lab-1',
        archivoInforme: {
          claveMinio: 'lab/p1/rpend.pdf',
          nombreArchivo: 'perfil.pdf',
          mimeType: 'application/pdf',
          tamanioBytes: 2048,
          hashSha256: 'c'.repeat(64),
        },
      });
      dbResultados.set('res-pend-1', resultadoPendiente);

      const mockRepRepo = {
        findActive: vi.fn().mockResolvedValue(null),
      };

      const useCase = new GenerarUrlDescargaUseCase(
        fakeRepo,
        storageMock,
        pacientePortMock as PacientePort,
        mockRepRepo as never,
        auditMock,
      );

      await expect(
        useCase.ejecutar('res-pend-1', pacienteMock.userId!, ['PACIENTE'], '192.168.1.10'),
      ).rejects.toThrow('se encuentra en proceso de validación facultativa');
    });

    it('regresión devolución → corrección → revisión: expone motivo previo al médico revisor, lo oculta al paciente y lo limpia al aprobar', async () => {
      const carga = new CargarResultadoLaboratorioUseCase(
        unitOfWorkMock,
        storageMock,
        pacientePortMock as PacientePort,
      );
      const creado = await carga.ejecutar(
        {
          patientDocument: pacienteMock.documentNumber,
          area: 'Hematología',
          examCode: 'HEM-REG-01',
          examName: 'Hemograma Regresión',
        },
        Buffer.from('%PDF-1.4 v1'),
        'hem-v1.pdf',
        'user-lab-1',
        '127.0.0.1',
      );

      const rechazar = new RechazarResultadoUseCase(unitOfWorkMock, dispRepoMock as DisponibilidadRepository);
      const motivoPrevio = 'Falta rango de referencia en recuento leucocitario.';
      const devuelto = await rechazar.ejecutar(
        creado.id,
        motivoPrevio,
        'user-doc-1',
        ['VALIDADOR'],
        '127.0.0.1',
        creado.version,
      );
      expect(devuelto.status).toBe('RECHAZADO');

      const rectificar = new RectificarResultadoDiagnosticoUseCase(
        unitOfWorkMock,
        fakeRepo,
        storageMock,
      );
      const corregido = await rectificar.ejecutar({
        resultId: creado.id,
        expectedServiceType: 'LABORATORIO',
        expectedVersion: devuelto.version,
        reportPdfBuffer: Buffer.from('%PDF-1.4 v2 corregido'),
        reportFileName: 'hem-v2.pdf',
        actorUserId: 'user-lab-1',
        actorRoles: ['LABORATORIO'],
        ipOrigin: '127.0.0.1',
      });
      expect(corregido.status).toBe('PENDIENTE_VALIDACION');

      // Médico revisor VE el motivo previo en su bandeja
      const bandeja = new ListarBandejaValidacionUseCase(
        fakeRepo,
        pacientePortMock as PacientePort,
        dispRepoMock as DisponibilidadRepository,
      );
      const pendientes = await bandeja.ejecutar('validador-uuid', 'LABORATORIO');
      const enBandeja = pendientes.find((item) => item.id === creado.id);
      expect(enBandeja?.rejectionReason).toBe(motivoPrevio);

      // Paciente NO ve el motivo previo
      const listaPaciente = new ListarResultadosPacienteUseCase(
        fakeRepo,
        dispRepoMock as DisponibilidadRepository,
      );
      const vistaPaciente = await listaPaciente.ejecutar(pacienteMock.id, ['PACIENTE']);
      const itemPaciente = vistaPaciente.find((item) => item.id === creado.id);
      expect(itemPaciente?.rejectionReason).toBeNull();
      expect(itemPaciente?.canDownload).toBe(false);

      // Al aprobar, el motivo previo se limpia definitivamente
      const configLocal = {
        get: () => 'test-secret-key-32-chars-length!!',
      } as unknown as ConfigService<Env, true>;
      const aprobar = new AprobarResultadoUseCase(
        unitOfWorkMock,
        dispRepoMock as DisponibilidadRepository,
        configLocal,
      );
      const aprobado = await aprobar.ejecutar(
        creado.id,
        'user-doc-1',
        ['VALIDADOR'],
        '127.0.0.1',
        corregido.version,
      );
      expect(aprobado.status).toBe('VALIDADO');
      expect(aprobado.rejectionReason).toBeNull();
    });
  });
});
