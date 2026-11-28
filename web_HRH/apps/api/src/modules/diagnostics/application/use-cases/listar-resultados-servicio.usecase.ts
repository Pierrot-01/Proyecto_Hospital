import { Inject, Injectable } from '@nestjs/common';
import type {
  DiagnosticResultItem,
  DiagnosticServiceType,
  DiagnosticStatus,
} from '@hhrh/contracts';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import { PACIENTE_PORT } from '../../../identity/application/ports/tokens';
import type { PacientePort } from '../../../identity/application/ports/paciente.port';
import type { DisponibilidadRepository } from '../../../appointments/application/ports/disponibilidad.repository';

@Injectable()
export class ListarResultadosServicioUseCase {
  constructor(
    @Inject('DiagnosticsRepository')
    private readonly repo: DiagnosticsRepository,
    @Inject(PACIENTE_PORT)
    private readonly pacientePort: PacientePort,
    @Inject('DisponibilidadRepository')
    private readonly dispRepo: DisponibilidadRepository,
  ) {}

  async ejecutar(
    serviceType: DiagnosticServiceType,
    filtro?: {
      status?: DiagnosticStatus | undefined;
      patientDocument?: string | undefined;
    },
  ): Promise<DiagnosticResultItem[]> {
    let patientId: string | undefined;
    if (filtro?.patientDocument) {
      const paciente = await this.pacientePort.findByDocumentNumber(filtro.patientDocument);
      if (!paciente) {
        return [];
      }
      patientId = paciente.id;
    }

    const resultados = await this.repo.findByServiceType(serviceType, {
      status: filtro?.status,
      patientId,
    });

    const items: DiagnosticResultItem[] = [];
    for (const r of resultados) {
      const [assets, paciente] = await Promise.all([
        this.repo.findAssetsByResultId(r.id),
        this.pacientePort.findById(r.pacienteId),
      ]);

      let doctorName: string | null = null;
      let doctorCmp: string | null = null;
      if (r.medicoValidadorId && this.dispRepo) {
        const doctor = await this.dispRepo.findDoctorById(r.medicoValidadorId);
        if (doctor) {
          doctorName = doctor.fullName;
          doctorCmp = doctor.cmpNumber;
        }
      }

      let displayStatus = 'En proceso de validación médica';
      if (r.estado === 'VALIDADO') {
        displayStatus = 'Publicado y Validado';
      } else if (r.estado === 'RECHAZADO') {
        displayStatus = 'Devuelto para corrección';
      }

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
        displayStatus,
        canDownload: true,
        doctorName,
        doctorCmp,
        validatedAt: r.estado === 'VALIDADO' ? (r.validadoEn?.toISOString() ?? null) : null,
        qrPayload: r.qrPayload ?? null,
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
