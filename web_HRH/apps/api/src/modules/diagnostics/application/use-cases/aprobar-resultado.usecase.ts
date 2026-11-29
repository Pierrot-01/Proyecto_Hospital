import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { Env } from '../../../../shared/config/env.schema';
import type { DiagnosticResultItem } from '@hhrh/contracts';
import {
  DIAGNOSTICS_UNIT_OF_WORK,
  type DiagnosticsUnitOfWork,
} from '../ports/diagnostics-unit-of-work.port';
import type { DisponibilidadRepository } from '../../../appointments/application/ports/disponibilidad.repository';
import { PoliticaInformeDiagnostico } from '../../domain/policies/politica-informe-diagnostico';

@Injectable()
export class AprobarResultadoUseCase {
  constructor(
    @Inject(DIAGNOSTICS_UNIT_OF_WORK)
    private readonly unitOfWork: DiagnosticsUnitOfWork,
    @Inject('DisponibilidadRepository')
    private readonly dispRepo: DisponibilidadRepository,
    @Inject(ConfigService)
    private readonly config: ConfigService<Env, true>,
  ) {}

  async ejecutar(
    resultId: string,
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
        'El profesional no cuenta con colegiatura médica (CMP) activa para firmar digitalmente el estudio.',
      );
    }

    const secretKey =
      this.config.get<string>('CLINICAL_HMAC_SECRET', { infer: true }) ??
      'dev-only-clinical-hmac-secret-change-me-32bytes';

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
          'El estudio ya se encuentra validado y sellado criptográficamente.',
        );
      }

      if (expectedVersion !== undefined && resultado.version !== expectedVersion) {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          `Conflicto de versión concurrente al aprobar: se esperaba versión ${expectedVersion}, pero la versión vigente es ${resultado.version}.`,
        );
      }

      const versionPrevia = resultado.version;
      resultado.validar(doctor.id, doctor.cmpNumber, secretKey);
      await tx.diagnostics.save(resultado, versionPrevia);

      await tx.outbox.enqueue('DIAGNOSTIC_RESULT_PUBLISHED', {
        resultId: resultado.id,
        patientId: resultado.pacienteId,
        serviceType: resultado.tipoServicio,
        examName: resultado.nombreExamen,
        doctorName: doctor.fullName,
        doctorCmp: doctor.cmpNumber,
        validatedAt: resultado.validadoEn?.toISOString(),
        qrPayload: resultado.qrPayload,
      });

      await tx.auditoria.append({
        tipoEvento: 'CLINICAL_REPORT_APPROVED',
        actorUsuarioId: doctorUserId,
        actorRoles,
        accion: 'APPROVE_DIAGNOSTIC_RESULT',
        recursoTipo: 'REPORT',
        recursoId: resultado.id,
        resultado: 'SUCCESS',
        ipOrigen: ipOrigin,
        userAgent: null,
        metadata: {
          pacienteId: resultado.pacienteId,
          doctorId: doctor.id,
          cmpNumber: doctor.cmpNumber,
          hashSha256: resultado.archivoInforme.hashSha256,
          firmaHmac: resultado.firmaHmac,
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
        displayStatus: 'Publicado y Validado',
        canDownload: true,
        doctorName: doctor.fullName,
        doctorCmp: doctor.cmpNumber,
        validatedAt: resultado.validadoEn?.toISOString() ?? null,
        qrPayload: resultado.qrPayload ?? null,
        rejectionReason: null,
        createdAt: resultado.creadoEn.toISOString(),
      };
    });
  }
}
