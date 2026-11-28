import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { RectifyDiagnosticResultResponse } from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import {
  DIAGNOSTICS_UNIT_OF_WORK,
  type DiagnosticsUnitOfWork,
} from '../ports/diagnostics-unit-of-work.port';
import {
  STORAGE_CLEANUP_REPOSITORY,
  type StorageCleanupRepository,
} from '../ports/storage-cleanup.repository';
import type { StoragePort } from '../ports/storage.port';
import type {
  ResultadoDiagnostico,
  TipoServicioDiagnostico,
} from '../../domain/entities/resultado-diagnostico';
import { EstudioAsset } from '../../domain/entities/estudio-asset';
import type { ImagenRepresentativaInput } from './cargar-estudio-imagenes.usecase';

type DiagnosticsReadOnlyView = Pick<
  DiagnosticsRepository,
  'findById' | 'findAssetsByResultId'
>;

@Injectable()
export class RectificarResultadoDiagnosticoUseCase {
  private readonly logger = new Logger(RectificarResultadoDiagnosticoUseCase.name);

  constructor(
    @Inject(DIAGNOSTICS_UNIT_OF_WORK)
    private readonly unitOfWork: DiagnosticsUnitOfWork,
    @Inject('DiagnosticsRepository')
    private readonly readRepo: DiagnosticsReadOnlyView,
    @Inject('StoragePort')
    private readonly storage: StoragePort,
    @Optional()
    @Inject(STORAGE_CLEANUP_REPOSITORY)
    private readonly cleanupRepo?: StorageCleanupRepository,
  ) {}

  async ejecutar(params: {
    resultId: string;
    expectedServiceType: TipoServicioDiagnostico;
    expectedVersion: number;
    reportPdfBuffer: Buffer;
    reportFileName: string;
    precomputedReportSha256?: string;
    imagenes?: ImagenRepresentativaInput[];
    actorUserId: string;
    actorRoles: string[];
    ipOrigin: string;
  }): Promise<RectifyDiagnosticResultResponse> {
    const {
      resultId,
      expectedServiceType,
      expectedVersion,
      reportPdfBuffer,
      reportFileName,
      precomputedReportSha256,
      imagenes,
      actorUserId,
      actorRoles,
      ipOrigin,
    } = params;

    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'El parámetro expectedVersion debe ser un entero positivo.',
      );
    }

    if (reportPdfBuffer.length > 10 * 1024 * 1024) {
      throw new AppException(
        ERRORES.PAYLOAD_TOO_LARGE,
        413,
        'El informe PDF supera el tamaño máximo permitido de 10 MB.',
      );
    }

    if (imagenes && imagenes.length > 3) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Se permite un máximo de 3 imágenes representativas por estudio radiológico (Directiva RC06).',
      );
    }

    // Consulta preliminar justificada de solo lectura para fallar rápido antes de transmitir binarios a MinIO.
    // Todas las decisiones dependientes del estado y de la versión se revalidan obligatoriamente dentro de la transacción.
    const preliminar = await this.readRepo.findById(resultId);
    if (!preliminar) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El estudio diagnóstico solicitado no existe.');
    }

    if (preliminar.tipoServicio !== expectedServiceType) {
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        `El estudio pertenece al servicio ${preliminar.tipoServicio} y no puede modificarse desde ${expectedServiceType}.`,
      );
    }

    if (preliminar.estado === 'VALIDADO') {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        'El estudio ya se encuentra validado y sellado criptográficamente; es inmutable.',
      );
    }

    if (preliminar.version !== expectedVersion) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        `Conflicto de versión concurrente: se esperaba versión ${expectedVersion}, pero la versión actual es ${preliminar.version}.`,
      );
    }

    // Identificador único por operación: jamás reutiliza claves por número de versión ni colisiona entre rectificaciones concurrentes
    const operationId = randomUUID();
    const nuevoHash =
      precomputedReportSha256 && /^[0-9a-f]{64}$/i.test(precomputedReportSha256)
        ? precomputedReportSha256.toLowerCase()
        : createHash('sha256').update(reportPdfBuffer).digest('hex');
    const nuevaClaveInforme =
      expectedServiceType === 'LABORATORIO'
        ? `lab/${preliminar.pacienteId}/${resultId}/${operationId}-report.pdf`
        : `imaging/${preliminar.pacienteId}/${resultId}/${operationId}-report.pdf`;

    const nuevosAssetsConBuffer: Array<{ asset: EstudioAsset; buffer: Buffer }> = [];
    if (expectedServiceType === 'IMAGENES' && imagenes !== undefined) {
      let order = 1;
      for (const img of imagenes) {
        const assetHash =
          img.sha256Hex && /^[0-9a-f]{64}$/i.test(img.sha256Hex)
            ? img.sha256Hex.toLowerCase()
            : createHash('sha256').update(img.buffer).digest('hex');
        const assetId = randomUUID();
        const ext = img.mimeType.includes('png') ? 'png' : 'jpg';
        const assetKey = `imaging/${preliminar.pacienteId}/${resultId}/${operationId}-asset-${order}.${ext}`;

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
        nuevosAssetsConBuffer.push({ asset, buffer: img.buffer });
      }
    }

    // ETAPA 1 (PRE-COMMIT): Subida de nuevos objetos únicos y transacción atómica en PostgreSQL.
    // Este bloque try/catch termina exactamente al confirmarse unitOfWork.execute(); ninguna operación
    // posterior al commit puede entrar en este catch ni activar compensación sobre los archivos vigentes.
    const uploadedByThisOp: string[] = [];
    let resultadoActualizado: ResultadoDiagnostico;
    let candidatosBorradorSustituido: string[];

    try {
      await this.storage.uploadFile(nuevaClaveInforme, reportPdfBuffer, 'application/pdf');
      uploadedByThisOp.push(nuevaClaveInforme);

      for (const item of nuevosAssetsConBuffer) {
        await this.storage.uploadFile(item.asset.fileKey, item.buffer, item.asset.mimeType);
        uploadedByThisOp.push(item.asset.fileKey);
      }

      const confirmacion = await this.unitOfWork.execute(resultId, async (tx) => {
        const actual = await tx.diagnostics.findById(resultId);
        if (!actual) {
          throw new AppException(
            ERRORES.NOT_FOUND,
            404,
            'El estudio diagnóstico solicitado no existe.',
          );
        }

        if (actual.tipoServicio !== expectedServiceType) {
          throw new AppException(
            ERRORES.FORBIDDEN_SCOPE,
            403,
            `El estudio pertenece al servicio ${actual.tipoServicio} y no puede modificarse desde ${expectedServiceType}.`,
          );
        }

        if (actual.estado === 'VALIDADO') {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            'El estudio ya se encuentra validado y sellado criptográficamente; es inmutable.',
          );
        }

        if (actual.version !== expectedVersion) {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            `Conflicto de versión concurrente: se esperaba versión ${expectedVersion}, pero la versión vigente es ${actual.version}.`,
          );
        }

        const assetsPrevios =
          expectedServiceType === 'IMAGENES' && imagenes !== undefined
            ? await tx.diagnostics.findAssetsByResultId(resultId)
            : [];

        const previo = actual.rectificarInforme(
          {
            claveMinio: nuevaClaveInforme,
            nombreArchivo: reportFileName,
            mimeType: 'application/pdf',
            tamanioBytes: reportPdfBuffer.length,
            hashSha256: nuevoHash,
          },
          actorUserId,
        );

        await tx.diagnostics.save(actual, expectedVersion);

        if (expectedServiceType === 'IMAGENES' && imagenes !== undefined) {
          await tx.diagnostics.replaceAssets(
            resultId,
            nuevosAssetsConBuffer.map((x) => x.asset),
          );
        }

        await tx.auditoria.append({
          tipoEvento:
            expectedServiceType === 'LABORATORIO'
              ? 'LAB_RESULT_RECTIFIED'
              : 'IMAGING_STUDY_RECTIFIED',
          actorUsuarioId: actorUserId,
          actorRoles,
          accion:
            expectedServiceType === 'LABORATORIO'
              ? 'RECTIFY_LAB_RESULT'
              : 'RECTIFY_IMAGING_STUDY',
          recursoTipo: 'REPORT',
          recursoId: resultId,
          resultado: 'SUCCESS',
          ipOrigen: ipOrigin,
          userAgent: null,
          metadata: {
            pacienteId: actual.pacienteId,
            operationId,
            expectedVersion,
            version: actual.version,
            previousStatus: previo.estadoAnterior,
            resolvedRejectionReason: previo.motivoRechazoPrevio,
            previousHashSha256: previo.hashAnterior,
            newHashSha256: nuevoHash,
          },
        });

        const clavesSustituidas = [
          previo.claveMinioAnterior,
          ...assetsPrevios.map((a) => a.fileKey),
        ].filter((key) => Boolean(key) && !uploadedByThisOp.includes(key));

        // Registro duradero transaccional de candidatos de limpieza: sobrevive a caídas post-commit o fallos de MinIO
        if (tx.storageCleanup && clavesSustituidas.length > 0) {
          const bucketConfigurado = this.storage.getConfiguredBucket?.() ?? 'hospital-diagnostics';
          await tx.storageCleanup.registerCandidates(
            clavesSustituidas.map((objectKey) => ({
              bucket: bucketConfigurado,
              objectKey,
              resultId,
              origin: 'RECTIFY_POST_COMMIT' as const,
              reason: `Borrador sustituido por rectificación v${actual.version} (op ${operationId})`,
            })),
          );
        }

        return {
          resultadoActualizado: actual,
          candidatosBorradorSustituido: clavesSustituidas,
        };
      });

      resultadoActualizado = confirmacion.resultadoActualizado;
      candidatosBorradorSustituido = confirmacion.candidatosBorradorSustituido;
    } catch (error) {
      // Compensación estrictamente pre-commit: solo elimina objetos únicos creados por ESTA operación fallida
      for (const key of [...uploadedByThisOp].reverse()) {
        await this.storage.deleteFile(key).catch(async (cleanupErr: unknown) => {
          const detalle = cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr);
          this.logger.warn(
            `[cleanup-warning] No se pudo eliminar objeto MinIO compensatorio ${key}: ${detalle}`,
          );
          if (this.cleanupRepo) {
            const configuredBucket = this.storage.getConfiguredBucket?.() ?? 'hospital-diagnostics';
            await this.cleanupRepo
              .registerCandidates([
                {
                  bucket: configuredBucket,
                  objectKey: key,
                  resultId,
                  origin: 'UPLOAD_COMPENSATION_FAILED',
                  reason: `Fallo de compensación pre-commit (op ${operationId}): ${detalle}`,
                },
              ])
              .catch(() => undefined);
          }
        });
      }
      throw error;
    }

    // ETAPA 2 (POST-COMMIT): La nueva versión ya está confirmada en PostgreSQL.
    // Ningún fallo de lectura auxiliar ni de limpieza de borradores anteriores puede activar compensación
    // sobre uploadedByThisOp ni invalidar el resultado confirmado.
    await this.limpiarBorradoresSustituidosPostCommit(
      resultId,
      candidatosBorradorSustituido,
      uploadedByThisOp,
    );

    return {
      id: resultadoActualizado.id,
      status: resultadoActualizado.estado,
      hashSha256: nuevoHash,
      version: resultadoActualizado.version,
      ...(expectedServiceType === 'IMAGENES' && imagenes !== undefined
        ? { assetsCount: nuevosAssetsConBuffer.length }
        : {}),
    };
  }

  private async limpiarBorradoresSustituidosPostCommit(
    resultId: string,
    candidatosBorradorSustituido: readonly string[],
    uploadedByThisOp: readonly string[],
  ): Promise<void> {
    const clavesNuevasVigentes = new Set<string>(uploadedByThisOp);
    const candidatos = candidatosBorradorSustituido.filter(
      (key) => Boolean(key) && !clavesNuevasVigentes.has(key),
    );
    if (candidatos.length === 0) {
      return;
    }

    let vigentePostCommit: ResultadoDiagnostico | null;
    let assetsPostCommit: EstudioAsset[];

    try {
      vigentePostCommit = await this.readRepo.findById(resultId);
      assetsPostCommit = await this.readRepo.findAssetsByResultId(resultId);
    } catch (readError) {
      const detalle = readError instanceof Error ? readError.message : String(readError);
      this.logger.warn(
        `[cleanup-warning] Falló la consulta de verificación post-commit para el estudio ${resultId}; se conserva íntegro el resultado confirmado y se omite el borrado de borradores previos (${candidatos.join(', ')}): ${detalle}`,
      );
      return;
    }

    const clavesVigentesProtegidas = new Set<string>(clavesNuevasVigentes);
    if (vigentePostCommit?.archivoInforme.claveMinio) {
      clavesVigentesProtegidas.add(vigentePostCommit.archivoInforme.claveMinio);
    }
    for (const asset of assetsPostCommit) {
      clavesVigentesProtegidas.add(asset.fileKey);
    }

    const bucketConfigurado = this.storage.getConfiguredBucket?.() ?? 'hospital-diagnostics';
    for (const oldKey of candidatos) {
      if (clavesVigentesProtegidas.has(oldKey)) {
        continue;
      }
      try {
        await this.storage.deleteFile(oldKey);
        if (this.cleanupRepo) {
          await this.cleanupRepo
            .markResolvedByKeys([{ bucket: bucketConfigurado, objectKey: oldKey }], 'DELETED')
            .catch(() => undefined);
        }
      } catch (cleanupErr: unknown) {
        const detalle = cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr);
        this.logger.warn(
          `[cleanup-warning] No se pudo limpiar borrador sustituido ${oldKey} del estudio ${resultId}; permanece registrado en storage_cleanup_candidates para reintento diferido: ${detalle}`,
        );
      }
    }
  }
}
