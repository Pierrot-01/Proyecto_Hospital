import { Inject, Injectable } from '@nestjs/common';
import type { DownloadAssetResponse } from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import type { StoragePort } from '../ports/storage.port';
import { PACIENTE_PORT, REPRESENTACION_REPOSITORY } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import type { RepresentacionRepository } from '../../../identity/application/ports/representacion.repository';
import { PoliticaAccesoResultado } from '../../domain/policies/politica-acceso-resultado';
import { TiempoExpiracion } from '../../domain/value-objects/tiempo-expiracion';

export type { DownloadAssetResponse };

@Injectable()
export class GenerarEnlaceDescargaAssetUseCase {
  constructor(
    @Inject('DiagnosticsRepository')
    private readonly repo: DiagnosticsRepository,
    @Inject('StoragePort')
    private readonly storage: StoragePort,
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
    @Inject(REPRESENTACION_REPOSITORY)
    private readonly representacionRepo: RepresentacionRepository,
    @Inject('AuditoriaServicePort')
    private readonly auditService: AuditoriaServicePort,
  ) {}

  async ejecutar(
    resultId: string,
    assetId: string,
    actorUserId: string,
    actorRoles: string[],
    ipOrigin: string,
    userAgent?: string,
  ): Promise<DownloadAssetResponse> {
    const resultado = await this.repo.findById(resultId);
    if (!resultado) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El resultado clínico solicitado no existe.');
    }

    const assets = await this.repo.findAssetsByResultId(resultId);
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        404,
        'La imagen radiológica solicitada no existe o no pertenece a este estudio.',
      );
    }

    const paciente = await this.pacientePort.findById(resultado.pacienteId);
    if (!paciente) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'Paciente no encontrado.');
    }

    const patientUserId = paciente.userId;
    let esRepresentanteActivoConAlcance = false;

    if (actorRoles.includes('REPRESENTANTE')) {
      const rep = await this.representacionRepo.findActive(paciente.id, actorUserId);
      const ahora = new Date();
      if (rep && rep.estaVigente(ahora) && rep.cubreAlcance('RESULTADOS')) {
        esRepresentanteActivoConAlcance = true;
      }
    }

    const acceso = PoliticaAccesoResultado.puedeDescargar({
      resultado,
      actorUserId,
      actorRoles,
      patientUserId,
      esRepresentanteActivoConAlcance,
    });

    if (!acceso.permitido) {
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        acceso.razon ?? 'Acceso denegado a la descarga de la imagen radiológica.',
      );
    }

    const ttl = new TiempoExpiracion(900);
    const downloadUrl = await this.storage.generatePresignedDownloadUrl(
      asset.fileKey,
      ttl.valorEnSegundos,
    );

    await this.auditService.append({
      tipoEvento: 'CLINICAL_DATA_DOWNLOAD',
      actorUsuarioId: actorUserId,
      actorRoles,
      accion: 'DOWNLOAD_DIAGNOSTIC_ASSET',
      recursoTipo: 'REPORT',
      recursoId: resultado.id,
      resultado: 'SUCCESS',
      ipOrigen: ipOrigin,
      userAgent: userAgent ?? null,
      metadata: {
        pacienteId: resultado.pacienteId,
        resultId: resultado.id,
        assetId: asset.id,
        fileKey: asset.fileKey,
        expiresInSeconds: ttl.valorEnSegundos,
        hashSha256: asset.hashSha256,
      },
    });

    return {
      resultId: resultado.id,
      assetId: asset.id,
      downloadUrl,
      expiresInSeconds: ttl.valorEnSegundos,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
    };
  }
}
