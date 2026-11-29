import { Inject, Injectable } from '@nestjs/common';
import type { PreviewAssetUrlItem, PreviewValidationResponse } from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import type { StoragePort } from '../ports/storage.port';
import { TiempoExpiracion } from '../../domain/value-objects/tiempo-expiracion';
import type { DisponibilidadRepository } from '../../../appointments/application/ports/disponibilidad.repository';
import { PoliticaInformeDiagnostico } from '../../domain/policies/politica-informe-diagnostico';

@Injectable()
export class PrevisualizarResultadoValidacionUseCase {
  constructor(
    @Inject('DiagnosticsRepository')
    private readonly repo: DiagnosticsRepository,
    @Inject('StoragePort')
    private readonly storage: StoragePort,
    @Inject('AuditoriaServicePort')
    private readonly auditService: AuditoriaServicePort,
    @Inject('DisponibilidadRepository')
    private readonly dispRepo: DisponibilidadRepository,
  ) {}

  async ejecutar(
    resultId: string,
    actorUserId: string,
    actorRoles: string[],
    ipOrigin: string,
  ): Promise<PreviewValidationResponse> {
    const resultado = await this.repo.findById(resultId);
    if (!resultado) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El estudio diagnóstico solicitado no existe.');
    }

    const doctor = await this.dispRepo.findDoctorByUserId(actorUserId);
    if (!PoliticaInformeDiagnostico.puedeInformar(doctor?.specialtyCode, resultado.tipoServicio)) {
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        PoliticaInformeDiagnostico.motivoRechazo(resultado.tipoServicio),
      );
    }

    const ttl = new TiempoExpiracion(300); // 5 minutos para revisión facultativa interna
    const reportPreviewUrl = await this.storage.generatePresignedDownloadUrl(
      resultado.archivoInforme.claveMinio,
      ttl.valorEnSegundos,
    );

    const assets = await this.repo.findAssetsByResultId(resultId);
    const assetItems: PreviewAssetUrlItem[] = [];
    for (const asset of assets) {
      const previewUrl = await this.storage.generatePresignedDownloadUrl(
        asset.fileKey,
        ttl.valorEnSegundos,
      );
      assetItems.push({
        assetId: asset.id,
        fileName: asset.fileName,
        mimeType: asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
        sizeBytes: asset.sizeBytes,
        assetOrder: asset.assetOrder,
        previewUrl,
      });
    }

    await this.auditService.append({
      tipoEvento: 'CLINICAL_REPORT_PREVIEWED',
      actorUsuarioId: actorUserId,
      actorRoles,
      accion: 'PREVIEW_DIAGNOSTIC_REPORT',
      recursoTipo: 'REPORT',
      recursoId: resultado.id,
      resultado: 'SUCCESS',
      ipOrigen: ipOrigin,
      userAgent: null,
      metadata: {
        pacienteId: resultado.pacienteId,
        status: resultado.estado,
        version: resultado.version,
        expiresInSeconds: ttl.valorEnSegundos,
        assetsCount: assetItems.length,
      },
    });

    return {
      resultId: resultado.id,
      status: resultado.estado,
      version: resultado.version,
      serviceType: resultado.tipoServicio,
      examCode: resultado.codigoExamen,
      examName: resultado.nombreExamen,
      reportPreviewUrl,
      reportFileName: resultado.archivoInforme.nombreArchivo,
      reportHashSha256: resultado.archivoInforme.hashSha256,
      expiresInSeconds: ttl.valorEnSegundos,
      assets: assetItems,
    };
  }
}
