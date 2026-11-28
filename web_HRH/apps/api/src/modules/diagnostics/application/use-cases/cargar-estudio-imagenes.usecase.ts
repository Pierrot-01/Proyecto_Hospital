import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { UploadImagingStudyInput, UploadImagingStudyResponse } from '@hhrh/contracts';
import {
  DIAGNOSTICS_UNIT_OF_WORK,
  type DiagnosticsUnitOfWork,
} from '../ports/diagnostics-unit-of-work.port';
import type { StoragePort } from '../ports/storage.port';
import { PACIENTE_PORT } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import { ResultadoDiagnostico } from '../../domain/entities/resultado-diagnostico';
import { EstudioAsset } from '../../domain/entities/estudio-asset';

export interface ImagenRepresentativaInput {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  sha256Hex?: string;
}

@Injectable()
export class CargarEstudioImagenesUseCase {
  private readonly logger = new Logger(CargarEstudioImagenesUseCase.name);

  constructor(
    @Inject(DIAGNOSTICS_UNIT_OF_WORK)
    private readonly unitOfWork: DiagnosticsUnitOfWork,
    @Inject('StoragePort')
    private readonly storage: StoragePort,
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
  ) {}

  async ejecutar(
    input: UploadImagingStudyInput,
    reportPdfBuffer: Buffer,
    reportFileName: string,
    imagenes: ImagenRepresentativaInput[],
    actorUserId: string,
    ipOrigin: string,
    precomputedReportSha256?: string,
  ): Promise<UploadImagingStudyResponse> {
    if (reportPdfBuffer.length > 10 * 1024 * 1024) {
      throw new AppException(
        ERRORES.PAYLOAD_TOO_LARGE,
        413,
        'El informe PDF supera el límite de 10 MB.',
      );
    }

    if (imagenes.length > 3) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Se permite un máximo de 3 imágenes representativas por estudio radiológico (Directiva RC06).',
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

    const reportHash =
      precomputedReportSha256 && /^[0-9a-f]{64}$/i.test(precomputedReportSha256)
        ? precomputedReportSha256.toLowerCase()
        : createHash('sha256').update(reportPdfBuffer).digest('hex');
    const resultId = randomUUID();
    const operationId = randomUUID();
    const reportKey = `imaging/${paciente.id}/${resultId}/${operationId}-report.pdf`;

    const resultado = new ResultadoDiagnostico({
      id: resultId,
      pacienteId: paciente.id,
      tipoServicio: 'IMAGENES',
      areaOModalidad: input.modality,
      codigoExamen: input.studyCode,
      nombreExamen: input.studyName,
      estado: 'PENDIENTE_VALIDACION',
      usuarioCargaId: actorUserId,
      archivoInforme: {
        claveMinio: reportKey,
        nombreArchivo: reportFileName,
        mimeType: 'application/pdf',
        tamanioBytes: reportPdfBuffer.length,
        hashSha256: reportHash,
      },
    });

    const assetsConBuffer: Array<{ asset: EstudioAsset; buffer: Buffer }> = [];
    let order = 1;
    for (const img of imagenes) {
      const assetHash =
        img.sha256Hex && /^[0-9a-f]{64}$/i.test(img.sha256Hex)
          ? img.sha256Hex.toLowerCase()
          : createHash('sha256').update(img.buffer).digest('hex');
      const assetId = randomUUID();
      const ext = img.mimeType.includes('png') ? 'png' : 'jpg';
      const assetKey = `imaging/${paciente.id}/${resultId}/${operationId}-asset-${order}.${ext}`;

      let asset: EstudioAsset;
      try {
        asset = new EstudioAsset({
          id: assetId,
          resultId,
          fileKey: assetKey,
          fileName: img.fileName,
          mimeType: img.mimeType,
          sizeBytes: img.buffer.length,
          hashSha256: assetHash,
          assetOrder: order++,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Imagen adjunta inválida.';
        const status = msg.includes('5 MB') ? 413 : 415;
        const code = status === 413 ? ERRORES.PAYLOAD_TOO_LARGE : ERRORES.UNSUPPORTED_MEDIA_TYPE;
        throw new AppException(code, status, msg);
      }
      assetsConBuffer.push({ asset, buffer: img.buffer });
    }

    const uploadedByThisOp: string[] = [];
    try {
      await this.storage.uploadFile(reportKey, reportPdfBuffer, 'application/pdf');
      uploadedByThisOp.push(reportKey);

      for (const item of assetsConBuffer) {
        await this.storage.uploadFile(item.asset.fileKey, item.buffer, item.asset.mimeType);
        uploadedByThisOp.push(item.asset.fileKey);
      }

      const assets = assetsConBuffer.map((item) => item.asset);
      await this.unitOfWork.execute(resultId, async (tx) => {
        await tx.diagnostics.save(resultado);
        if (assets.length > 0) {
          await tx.diagnostics.saveAssets(assets);
        }
        await tx.auditoria.append({
          tipoEvento: 'IMAGING_STUDY_UPLOADED',
          actorUsuarioId: actorUserId,
          actorRoles: ['IMAGENES'],
          accion: 'UPLOAD_IMAGING_STUDY',
          recursoTipo: 'REPORT',
          recursoId: resultId,
          resultado: 'SUCCESS',
          ipOrigen: ipOrigin,
          userAgent: null,
          metadata: {
            pacienteId: paciente.id,
            operationId,
            modality: input.modality,
            studyCode: input.studyCode,
            reportHash,
            assetsCount: assets.length,
            version: resultado.version,
          },
        });
      });

      return {
        id: resultId,
        status: resultado.estado,
        hashSha256: reportHash,
        version: resultado.version,
        assetsCount: assets.length,
      };
    } catch (error) {
      for (const key of [...uploadedByThisOp].reverse()) {
        await this.storage.deleteFile(key).catch((cleanupErr: unknown) => {
          this.logger.warn(
            `[cleanup-warning] No se pudo eliminar objeto MinIO compensatorio ${key}: ${cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)}`,
          );
        });
      }
      throw error;
    }
  }
}
