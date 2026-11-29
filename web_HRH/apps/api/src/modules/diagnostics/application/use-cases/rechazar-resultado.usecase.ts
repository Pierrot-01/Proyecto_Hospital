import { Inject, Injectable } from '@nestjs/common';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { DiagnosticResultItem } from '@hhrh/contracts';
import {
  DIAGNOSTICS_UNIT_OF_WORK,
  type DiagnosticsUnitOfWork,
} from '../ports/diagnostics-unit-of-work.port';
import type { DisponibilidadRepository } from '../../../appointments/application/ports/disponibilidad.repository';
import { PoliticaInformeDiagnostico } from '../../domain/policies/politica-informe-diagnostico';

@Injectable()
export class RechazarResultadoUseCase {
  constructor(
    @Inject(DIAGNOSTICS_UNIT_OF_WORK)
    private readonly unitOfWork: DiagnosticsUnitOfWork,
    @Inject('DisponibilidadRepository')
    private readonly dispRepo: DisponibilidadRepository,
  ) {}

  async ejecutar(
    resultId: string,
    motivo: string,
    doctorUserId: string,
    actorRoles: string[],
    ipOrigin: string,
    expectedVersion?: number,
  ): Promise<DiagnosticResultItem> {
    const doctor = await this.dispRepo.findDoctorByUserId(doctorUserId);
    if (
      !doctor ||
      doctor.active === false ||
      !doctor.cmpNumber ||
      doctor.cmpNumber.trim() === '' ||
      doctor.cmpNumber === 'CMP-UNKNOWN'
    ) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'El profesional no cuenta con colegiatura médica (CMP) activa para observar o rechazar el estudio.',
      );
    }

    return await this.unitOfWork.execute(resultId, async (tx) => {
      const resultado = await tx.diagnostics.findById(resultId);
      if (!resultado) {
        throw new AppException(ERRORES.NOT_FOUND, 404, 'El estudio diagnóstico no existe.');
      }

      if (!PoliticaInformeDiagnostico.puedeInformar(doctor.specialtyCode, resultado.tipoServicio)) {
        throw new AppException(
          ERRORES.FORBIDDEN_SCOPE,
          403,
          PoliticaInformeDiagnostico.motivoRechazo(resultado.tipoServicio),
        );
      }

      if (resultado.estado === 'VALIDADO') {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          'No se puede rechazar un estudio que ya fue previamente validado y publicado.',
        );
      }

      if (expectedVersion !== undefined && resultado.version !== expectedVersion) {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          `Conflicto de versión concurrente al rechazar: se esperaba versión ${expectedVersion}, pero la versión vigente es ${resultado.version}.`,
        );
      }

      const versionPrevia = resultado.version;

      try {
        resultado.rechazar(motivo, doctor.id);
      } catch (error) {
        throw new AppException(
          ERRORES.VALIDATION_ERROR,
          422,
          error instanceof Error ? error.message : 'Motivo de rechazo inválido.',
        );
      }

      await tx.diagnostics.save(resultado, versionPrevia);

      await tx.auditoria.append({
        tipoEvento: 'CLINICAL_REPORT_REJECTED',
        actorUsuarioId: doctorUserId,
        actorRoles,
        accion: 'REJECT_DIAGNOSTIC_RESULT',
        recursoTipo: 'REPORT',
        recursoId: resultado.id,
        resultado: 'SUCCESS',
        ipOrigen: ipOrigin,
        userAgent: null,
        metadata: {
          pacienteId: resultado.pacienteId,
          doctorId: doctor.id,
          cmpNumber: doctor.cmpNumber,
          motivo: resultado.motivoRechazo,
          version: resultado.version,
        },
      });

      return {
        id: resultado.id,
        patientId: resultado.pacienteId,
        serviceType: resultado.tipoServicio,
        areaOrModality: resultado.areaOModalidad,
        examCode: resultado.codigoExamen,
        examName: resultado.nombreExamen,
        status: resultado.estado,
        version: resultado.version,
        displayStatus: 'Observado / Pendiente de corrección',
        canDownload: false,
        doctorName: doctor.fullName,
        doctorCmp: doctor.cmpNumber,
        validatedAt: resultado.validadoEn?.toISOString() ?? null,
        qrPayload: null,
        rejectionReason: resultado.motivoRechazo ?? null,
        createdAt: resultado.creadoEn.toISOString(),
      };
    });
  }
}
