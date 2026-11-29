import { Inject, Injectable } from '@nestjs/common';
import type { DiagnosticResultItem, DiagnosticServiceType } from '@hhrh/contracts';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import { PACIENTE_PORT } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import type { DisponibilidadRepository } from '../../../appointments/application/ports/disponibilidad.repository';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { PoliticaInformeDiagnostico } from '../../domain/policies/politica-informe-diagnostico';

@Injectable()
export class ListarBandejaValidacionUseCase {
  constructor(
    @Inject('DiagnosticsRepository')
    private readonly repo: DiagnosticsRepository,
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
    @Inject('DisponibilidadRepository')
    private readonly dispRepo: DisponibilidadRepository,
  ) {}

  /**
   * Devuelve solo los estudios que el médico puede informar según su especialidad:
   * el radiólogo ve imágenes y el patólogo clínico, laboratorio.
   */
  async ejecutar(
    actorUserId: string,
    serviceType?: DiagnosticServiceType,
  ): Promise<DiagnosticResultItem[]> {
    const doctor = await this.dispRepo.findDoctorByUserId(actorUserId);
    const permitidos = PoliticaInformeDiagnostico.serviciosPermitidos(doctor?.specialtyCode);

    if (serviceType !== undefined && !permitidos.includes(serviceType)) {
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        PoliticaInformeDiagnostico.motivoRechazo(serviceType),
      );
    }

    const servicios = serviceType !== undefined ? [serviceType] : permitidos;
    const pendientes = (
      await Promise.all(servicios.map((servicio) => this.repo.findPendingValidation(servicio)))
    ).flat();
    const items: DiagnosticResultItem[] = [];

    for (const r of pendientes) {
      const assets = await this.repo.findAssetsByResultId(r.id);
      const paciente = await this.pacientePort.findById(r.pacienteId);

      items.push({
        id: r.id,
        patientId: r.pacienteId,
        ...(paciente
          ? {
              patientDocument: paciente.documentNumber,
              patientName: `${paciente.firstName} ${paciente.lastName}`.trim(),
            }
          : {}),
        serviceType: r.tipoServicio,
        areaOrModality: r.areaOModalidad,
        examCode: r.codigoExamen,
        examName: r.nombreExamen,
        status: r.estado,
        version: r.version,
        displayStatus: 'Pendiente de Validación Facultativa',
        canDownload: false,
        doctorName: null,
        doctorCmp: null,
        validatedAt: null,
        qrPayload: null,
        rejectionReason: r.motivoRechazo ?? null,
        assets: assets.map((a) => ({
          id: a.id,
          fileName: a.fileName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          assetOrder: a.assetOrder,
        })),
        createdAt: r.creadoEn.toISOString(),
      });
    }

    return items;
  }
}
