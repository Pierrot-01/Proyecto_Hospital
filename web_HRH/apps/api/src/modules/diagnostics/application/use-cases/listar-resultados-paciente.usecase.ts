import { Inject, Injectable } from '@nestjs/common';
import type { DiagnosticResultItem, DiagnosticServiceType } from '@hhrh/contracts';
import type { DiagnosticsRepository } from '../ports/diagnostics.repository';
import type { DisponibilidadRepository } from '../../../appointments/application/ports/disponibilidad.repository';
import { PoliticaAccesoResultado } from '../../domain/policies/politica-acceso-resultado';

@Injectable()
export class ListarResultadosPacienteUseCase {
  constructor(
    @Inject('DiagnosticsRepository')
    private readonly repo: DiagnosticsRepository,
    @Inject('DisponibilidadRepository')
    private readonly dispRepo: DisponibilidadRepository,
  ) {}

  async ejecutar(
    pacienteId: string,
    actorRoles: string[],
    serviceType?: DiagnosticServiceType,
  ): Promise<DiagnosticResultItem[]> {
    const resultados = await this.repo.findByPatientId(pacienteId, {
      serviceType,
      onlyValidated: false,
    });

    const items: DiagnosticResultItem[] = [];

    for (const r of resultados) {
      const esClinico = PoliticaAccesoResultado.esClinicoAutorizado(actorRoles, r.tipoServicio);

      const esSoloServicioEspecifico =
        !actorRoles.includes('VALIDADOR') &&
        !actorRoles.includes('MEDICO') &&
        !actorRoles.includes('PACIENTE') &&
        !actorRoles.includes('REPRESENTANTE');
      if (esSoloServicioEspecifico && !esClinico) {
        continue;
      }

      const canDownload = r.puedeDescargarsePorPaciente() || esClinico;
      const assets = canDownload ? await this.repo.findAssetsByResultId(r.id) : [];

      let doctorName: string | null = null;
      let doctorCmp: string | null = null;
      if ((r.estado === 'VALIDADO' || esClinico) && r.medicoValidadorId && this.dispRepo) {
        const doctor = await this.dispRepo.findDoctorById(r.medicoValidadorId);
        if (doctor) {
          doctorName = doctor.fullName;
          doctorCmp = doctor.cmpNumber;
        }
      }

      let displayStatus = 'En proceso de validación médica';
      if (r.estado === 'VALIDADO') {
        displayStatus = 'Publicado y Disponible';
      } else if (r.estado === 'RECHAZADO' && esClinico) {
        displayStatus = 'Observado Técnicamente';
      }

      const externalStatus = !esClinico && r.estado === 'RECHAZADO' ? 'PENDIENTE_VALIDACION' : r.estado;

      items.push({
        id: r.id,
        patientId: r.pacienteId,
        serviceType: r.tipoServicio,
        areaOrModality: r.areaOModalidad,
        examCode: r.codigoExamen,
        examName: r.nombreExamen,
        status: externalStatus,
        version: r.version,
        displayStatus,
        canDownload,
        doctorName: r.estado === 'VALIDADO' || esClinico ? doctorName : null,
        doctorCmp: r.estado === 'VALIDADO' || esClinico ? doctorCmp : null,
        validatedAt: r.estado === 'VALIDADO' ? (r.validadoEn?.toISOString() ?? null) : null,
        qrPayload: canDownload ? (r.qrPayload ?? null) : null,
        rejectionReason: esClinico ? (r.motivoRechazo ?? null) : null,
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
