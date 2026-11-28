import { Inject, Injectable } from '@nestjs/common';
import type { DiagnosticResultItem, DiagnosticServiceType } from '@hhrh/contracts';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import { PACIENTE_PORT } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';

@Injectable()
export class ListarBandejaValidacionUseCase {
  constructor(
    @Inject('DiagnosticsRepository')
    private readonly repo: DiagnosticsRepository,
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
  ) {}

  async ejecutar(serviceType?: DiagnosticServiceType): Promise<DiagnosticResultItem[]> {
    const pendientes = await this.repo.findPendingValidation(serviceType);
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
