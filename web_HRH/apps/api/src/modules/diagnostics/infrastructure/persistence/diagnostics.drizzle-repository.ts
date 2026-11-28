import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import {
  ResultadoDiagnostico,
  type TipoServicioDiagnostico,
} from '../../domain/entities/resultado-diagnostico';
import { EstudioAsset } from '../../domain/entities/estudio-asset';
import type { DiagnosticsRepository } from '../../application/ports/diagnostics.repository';
import { diagnosticResults, diagnosticStudyAssets } from './schema';

type FilaResultado = typeof diagnosticResults.$inferSelect;
type FilaAsset = typeof diagnosticStudyAssets.$inferSelect;

@Injectable()
export class DiagnosticsDrizzleRepository implements DiagnosticsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  private mapearADominio(fila: FilaResultado): ResultadoDiagnostico {
    return new ResultadoDiagnostico({
      id: fila.id,
      pacienteId: fila.patientId,
      tipoServicio: fila.serviceType,
      areaOModalidad: fila.areaOrModality,
      codigoExamen: fila.examCode,
      nombreExamen: fila.examName,
      estado: fila.status,
      usuarioCargaId: fila.uploadedByUserId,
      archivoInforme: {
        claveMinio: fila.reportFileKey,
        nombreArchivo: fila.reportFileName,
        mimeType: fila.reportMimeType,
        tamanioBytes: fila.reportSizeBytes,
        hashSha256: fila.reportHashSha256,
      },
      medicoValidadorId: fila.validatedByDoctorId,
      validadoEn: fila.validatedAt ? new Date(fila.validatedAt) : null,
      firmaHmac: fila.hmacSignature,
      qrPayload: fila.qrPayload,
      motivoRechazo: fila.rejectionReason,
      version: fila.version,
      creadoEn: new Date(fila.createdAt),
      actualizadoEn: new Date(fila.updatedAt),
    });
  }

  private mapearAssetADominio(fila: FilaAsset): EstudioAsset {
    return new EstudioAsset({
      id: fila.id,
      resultId: fila.resultId,
      fileKey: fila.fileKey,
      fileName: fila.fileName,
      mimeType: fila.mimeType,
      sizeBytes: fila.sizeBytes,
      hashSha256: fila.hashSha256,
      assetOrder: fila.assetOrder,
      createdAt: new Date(fila.createdAt),
    });
  }

  async save(resultado: ResultadoDiagnostico, expectedPreviousVersion?: number): Promise<void> {
    const valores = {
      id: resultado.id,
      patientId: resultado.pacienteId,
      serviceType: resultado.tipoServicio,
      areaOrModality: resultado.areaOModalidad,
      examCode: resultado.codigoExamen,
      examName: resultado.nombreExamen,
      status: resultado.estado,
      uploadedByUserId: resultado.usuarioCargaId,
      reportFileKey: resultado.archivoInforme.claveMinio,
      reportFileName: resultado.archivoInforme.nombreArchivo,
      reportMimeType: resultado.archivoInforme.mimeType,
      reportSizeBytes: resultado.archivoInforme.tamanioBytes,
      reportHashSha256: resultado.archivoInforme.hashSha256,
      validatedByDoctorId: resultado.medicoValidadorId ?? null,
      validatedAt: resultado.validadoEn ?? null,
      hmacSignature: resultado.firmaHmac ?? null,
      qrPayload: resultado.qrPayload ?? null,
      rejectionReason: resultado.motivoRechazo ?? null,
      version: resultado.version,
      createdAt: resultado.creadoEn,
      updatedAt: resultado.actualizadoEn,
    };

    const setWhereClause =
      expectedPreviousVersion !== undefined
        ? sql`${diagnosticResults.status} <> 'VALIDADO' AND ${diagnosticResults.version} = ${expectedPreviousVersion}`
        : ne(diagnosticResults.status, 'VALIDADO');

    const actualizados = await this.db
      .insert(diagnosticResults)
      .values(valores)
      .onConflictDoUpdate({
        target: diagnosticResults.id,
        set: {
          status: valores.status,
          uploadedByUserId: valores.uploadedByUserId,
          reportFileKey: valores.reportFileKey,
          reportFileName: valores.reportFileName,
          reportMimeType: valores.reportMimeType,
          reportSizeBytes: valores.reportSizeBytes,
          reportHashSha256: valores.reportHashSha256,
          validatedByDoctorId: valores.validatedByDoctorId,
          validatedAt: valores.validatedAt,
          hmacSignature: valores.hmacSignature,
          qrPayload: valores.qrPayload,
          rejectionReason: valores.rejectionReason,
          version: valores.version,
          updatedAt: valores.updatedAt,
        },
        setWhere: setWhereClause,
      })
      .returning({ id: diagnosticResults.id });

    if (actualizados.length === 0) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        'Conflicto de concurrencia o inmutabilidad: el estudio ya fue validado o modificado concurrentemente.',
      );
    }
  }

  async findById(id: string): Promise<ResultadoDiagnostico | null> {
    const filas = await this.db
      .select()
      .from(diagnosticResults)
      .where(eq(diagnosticResults.id, id))
      .limit(1);

    if (!filas[0]) return null;
    return this.mapearADominio(filas[0]);
  }

  async findByPatientId(
    patientId: string,
    filter?: {
      serviceType?: TipoServicioDiagnostico | undefined;
      onlyValidated?: boolean | undefined;
    },
  ): Promise<ResultadoDiagnostico[]> {
    const condiciones = [eq(diagnosticResults.patientId, patientId)];

    if (filter?.serviceType) {
      condiciones.push(eq(diagnosticResults.serviceType, filter.serviceType));
    }
    if (filter?.onlyValidated) {
      condiciones.push(eq(diagnosticResults.status, 'VALIDADO'));
    }

    const filas = await this.db
      .select()
      .from(diagnosticResults)
      .where(and(...condiciones))
      .orderBy(desc(diagnosticResults.createdAt));

    return filas.map((f) => this.mapearADominio(f));
  }

  async findPendingValidation(
    serviceType?: TipoServicioDiagnostico,
  ): Promise<ResultadoDiagnostico[]> {
    const condiciones = [eq(diagnosticResults.status, 'PENDIENTE_VALIDACION')];
    if (serviceType) {
      condiciones.push(eq(diagnosticResults.serviceType, serviceType));
    }

    const filas = await this.db
      .select()
      .from(diagnosticResults)
      .where(and(...condiciones))
      .orderBy(diagnosticResults.createdAt);

    return filas.map((f) => this.mapearADominio(f));
  }

  async findByServiceType(
    serviceType: TipoServicioDiagnostico,
    filter?: {
      status?: 'PENDIENTE_VALIDACION' | 'VALIDADO' | 'RECHAZADO' | undefined;
      patientId?: string | undefined;
    },
  ): Promise<ResultadoDiagnostico[]> {
    const condiciones = [eq(diagnosticResults.serviceType, serviceType)];
    if (filter?.status) {
      condiciones.push(eq(diagnosticResults.status, filter.status));
    }
    if (filter?.patientId) {
      condiciones.push(eq(diagnosticResults.patientId, filter.patientId));
    }

    const filas = await this.db
      .select()
      .from(diagnosticResults)
      .where(and(...condiciones))
      .orderBy(desc(diagnosticResults.updatedAt));

    return filas.map((f) => this.mapearADominio(f));
  }

  async saveAssets(assets: EstudioAsset[]): Promise<void> {
    if (assets.length === 0) return;
    const valores = assets.map((a) => ({
      id: a.id,
      resultId: a.resultId,
      fileKey: a.fileKey,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      hashSha256: a.hashSha256,
      assetOrder: a.assetOrder,
      createdAt: a.toJSON().createdAt ?? new Date(),
    }));

    await this.db.insert(diagnosticStudyAssets).values(valores);
  }

  async replaceAssets(resultId: string, assets: EstudioAsset[]): Promise<void> {
    await this.db
      .delete(diagnosticStudyAssets)
      .where(eq(diagnosticStudyAssets.resultId, resultId));
    if (assets.length > 0) {
      await this.saveAssets(assets);
    }
  }

  async findAssetsByResultId(resultId: string): Promise<EstudioAsset[]> {
    const filas = await this.db
      .select()
      .from(diagnosticStudyAssets)
      .where(eq(diagnosticStudyAssets.resultId, resultId))
      .orderBy(diagnosticStudyAssets.assetOrder);

    return filas.map((f) => this.mapearAssetADominio(f));
  }
}
