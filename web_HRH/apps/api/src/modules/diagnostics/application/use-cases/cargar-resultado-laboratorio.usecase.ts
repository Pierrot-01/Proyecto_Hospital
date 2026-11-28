import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { UploadLabResultInput, UploadLabResultResponse } from '@hhrh/contracts';
import {
  DIAGNOSTICS_UNIT_OF_WORK,
  type DiagnosticsUnitOfWork,
} from '../ports/diagnostics-unit-of-work.port';
import type { StoragePort } from '../ports/storage.port';
import { PACIENTE_PORT } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import { ResultadoDiagnostico } from '../../domain/entities/resultado-diagnostico';

@Injectable()
export class CargarResultadoLaboratorioUseCase {
  private readonly logger = new Logger(CargarResultadoLaboratorioUseCase.name);

  constructor(
    @Inject(DIAGNOSTICS_UNIT_OF_WORK)
    private readonly unitOfWork: DiagnosticsUnitOfWork,
    @Inject('StoragePort')
    private readonly storage: StoragePort,
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
  ) {}

  async ejecutar(
    input: UploadLabResultInput,
    pdfBuffer: Buffer,
    fileName: string,
    actorUserId: string,
    ipOrigin: string,
    precomputedSha256?: string,
  ): Promise<UploadLabResultResponse> {
    if (pdfBuffer.length > 10 * 1024 * 1024) {
      throw new AppException(
        ERRORES.PAYLOAD_TOO_LARGE,
        413,
        'El archivo PDF supera el tamaño máximo permitido de 10 MB.',
      );
    }

    const paciente = await this.pacientePort.findByDocumentNumber(input.patientDocument);
    if (!paciente) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        404,
        'No se encontró una ficha de paciente activa para el documento proporcionado.',
      );
    }

    const hashSha256 =
      precomputedSha256 && /^[0-9a-f]{64}$/i.test(precomputedSha256)
        ? precomputedSha256.toLowerCase()
        : createHash('sha256').update(pdfBuffer).digest('hex');
    const id = randomUUID();
    const operationId = randomUUID();
    const objectKey = `lab/${paciente.id}/${id}/${operationId}-report.pdf`;

    const resultado = new ResultadoDiagnostico({
      id,
      pacienteId: paciente.id,
      tipoServicio: 'LABORATORIO',
      areaOModalidad: input.area,
      codigoExamen: input.examCode,
      nombreExamen: input.examName,
      estado: 'PENDIENTE_VALIDACION',
      usuarioCargaId: actorUserId,
      archivoInforme: {
        claveMinio: objectKey,
        nombreArchivo: fileName,
        mimeType: 'application/pdf',
        tamanioBytes: pdfBuffer.length,
        hashSha256,
      },
    });

    await this.storage.uploadFile(objectKey, pdfBuffer, 'application/pdf');

    try {
      await this.unitOfWork.execute(id, async (tx) => {
        await tx.diagnostics.save(resultado);
        await tx.auditoria.append({
          tipoEvento: 'LAB_RESULT_UPLOADED',
          actorUsuarioId: actorUserId,
          actorRoles: ['LABORATORIO'],
          accion: 'UPLOAD_LAB_RESULT',
          recursoTipo: 'REPORT',
          recursoId: id,
          resultado: 'SUCCESS',
          ipOrigen: ipOrigin,
          userAgent: null,
          metadata: {
            pacienteId: paciente.id,
            operationId,
            area: input.area,
            examCode: input.examCode,
            hashSha256,
            sizeBytes: pdfBuffer.length,
            version: resultado.version,
          },
        });
      });
    } catch (error) {
      await this.storage.deleteFile(objectKey).catch((cleanupErr: unknown) => {
        this.logger.warn(
          `[cleanup-warning] No se pudo eliminar objeto MinIO compensatorio ${objectKey}: ${cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)}`,
        );
      });
      throw error;
    }

    return {
      id,
      status: resultado.estado,
      hashSha256,
      version: resultado.version,
    };
  }
}
