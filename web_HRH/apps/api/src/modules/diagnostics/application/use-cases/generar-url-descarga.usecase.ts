import { Inject, Injectable } from '@nestjs/common';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type { DownloadResultResponse } from '@hhrh/contracts';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import type { StoragePort } from '../ports/storage.port';
import { PACIENTE_PORT, REPRESENTACION_REPOSITORY } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import type { RepresentacionRepository } from '../../../identity/application/ports/representacion.repository';
import { PoliticaAccesoResultado } from '../../domain/policies/politica-acceso-resultado';
import { TiempoExpiracion } from '../../domain/value-objects/tiempo-expiracion';

@Injectable()
export class GenerarUrlDescargaUseCase {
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
    actorUserId: string,
    actorRoles: string[],
    ipOrigin: string,
    userAgent?: string,
  ): Promise<DownloadResultResponse> {
    const resultado = await this.repo.findById(resultId);
    if (!resultado) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El resultado clínico solicitado no existe.');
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
        acceso.razon ?? 'Acceso denegado a la descarga del informe clínico.',
      );
    }

    const ttl = new TiempoExpiracion(900);
    const downloadUrl = await this.storage.generatePresignedDownloadUrl(
      resultado.archivoInforme.claveMinio,
      ttl.valorEnSegundos,
    );

    await this.auditService.append({
      tipoEvento: 'CLINICAL_DATA_DOWNLOAD',
      actorUsuarioId: actorUserId,
      actorRoles,
      accion: 'DOWNLOAD_DIAGNOSTIC_REPORT',
      recursoTipo: 'REPORT',
      recursoId: resultado.id,
      resultado: 'SUCCESS',
      ipOrigen: ipOrigin,
      userAgent: userAgent ?? null,
      metadata: {
        pacienteId: resultado.pacienteId,
        claveMinio: resultado.archivoInforme.claveMinio,
        expiresInSeconds: ttl.valorEnSegundos,
        hashSha256: resultado.archivoInforme.hashSha256,
      },
    });

    return {
      resultId: resultado.id,
      downloadUrl,
      expiresInSeconds: ttl.valorEnSegundos,
      fileName: resultado.archivoInforme.nombreArchivo,
      mimeType: resultado.archivoInforme.mimeType,
    };
  }
}
