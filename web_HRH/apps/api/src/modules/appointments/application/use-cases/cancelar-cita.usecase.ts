import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type Redis from 'ioredis';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REDIS } from '../../../../shared/redis/redis.module';
import { PoliticaCancelacionCita } from '../../domain/policies/politica-cancelacion';
import type { AgendaUnitOfWork } from '../ports/agenda-unit-of-work.port';
import type { CitaRepository } from '../ports/cita.repository';

export interface CancelarCitaInput {
  appointmentId: string;
  reason: string;
  actorUserId: string;
  actorRoles: string[];
  ipOrigin: string;
  userAgent?: string | null | undefined;
}

export interface CitaCanceladaDto {
  id: string;
  code: string;
  status: string;
  cancellationReason: string;
  cancelledAt: string;
}

@Injectable()
export class CancelarCitaUseCase {
  private readonly logger = new Logger(CancelarCitaUseCase.name);

  constructor(
    @Inject('AgendaUnitOfWork')
    private readonly unitOfWork: AgendaUnitOfWork,
    @Inject('CitaRepository')
    private readonly citaRepo: CitaRepository,
    @Optional()
    @Inject(REDIS)
    private readonly redis?: Redis,
  ) {}

  async execute(input: CancelarCitaInput): Promise<CitaCanceladaDto> {
    const cita = await this.citaRepo.findById(input.appointmentId);

    if (!cita) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'La cita médica solicitada no fue encontrada.',
      );
    }

    if (!cita.estaActiva()) {
      throw new AppException(
        ERRORES.CONFLICT,
        HttpStatus.CONFLICT,
        `La cita no puede ser cancelada porque se encuentra en estado ${cita.estado}.`,
      );
    }

    const esPersonalHospitalario = input.actorRoles.some((r) =>
      ['AGENTE_ADMISION', 'ADMINISTRADOR'].includes(r),
    );

    const now = new Date();
    const evaluacion = PoliticaCancelacionCita.evaluar(cita.fechaHora, now, esPersonalHospitalario);

    if (!evaluacion.permitida) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        HttpStatus.UNPROCESSABLE_ENTITY,
        evaluacion.razonRechazo ?? 'No se cumple la política de anticipación para cancelación de citas.',
      );
    }

    const citaCancelada = await this.unitOfWork.execute(cita.medicoId, async (tx) => {
      // Re-verificar cita dentro de la transacción bajo bloqueo advisory de PostgreSQL
      const citaTx = await tx.citas.findById(cita.id);
      if (!citaTx || !citaTx.estaActiva()) {
        throw new AppException(
          ERRORES.CONFLICT,
          HttpStatus.CONFLICT,
          `La cita ya no se encuentra activa para ser cancelada.`,
        );
      }

      citaTx.cancelar(input.reason, input.actorUserId, now, esPersonalHospitalario);

      // 1. Persistir cambio de estado de cita en PostgreSQL (T047)
      await tx.citas.save(citaTx);

      // 2. Encolar evento APPOINTMENT_CANCELLED en outbox en la misma transacción (T047)
      await tx.outbox.enqueue('APPOINTMENT_CANCELLED', {
        appointmentId: citaTx.id,
        appointmentCode: citaTx.codigo,
        patientId: citaTx.pacienteId,
        doctorId: citaTx.medicoId,
        dateTime: citaTx.fechaHora.toISOString(),
        cancellationReason: input.reason,
        cancelledByUserId: input.actorUserId,
        cancelledAt: (citaTx.canceladoEn ?? now).toISOString(),
        cancelledByHospital: esPersonalHospitalario,
        actorUserId: input.actorUserId,
      });

      // 3. Registrar auditoría inmutable en la misma transacción (T047)
      await tx.auditoria.append({
        tipoEvento: 'APPOINTMENT_CANCELLED',
        actorUsuarioId: input.actorUserId,
        actorRoles: input.actorRoles,
        accion: 'CANCELAR_CITA',
        recursoTipo: 'APPOINTMENT',
        recursoId: citaTx.id,
        resultado: 'SUCCESS',
        ipOrigen: input.ipOrigin,
        userAgent: input.userAgent ?? null,
        metadata: {
          codigo: citaTx.codigo,
          pacienteId: citaTx.pacienteId,
          motivo: input.reason,
          esPersonalHospitalario,
        },
      });

      return citaTx;
    });

    // Invalidar cache de disponibilidad en Redis usando SCAN no bloqueante tras el commit
    if (this.redis) {
      try {
        if (typeof this.redis.scan === 'function') {
          let cursor = '0';
          do {
            const [nextCursor, keys] = await this.redis.scan(
              cursor,
              'MATCH',
              'cache:availability:*',
              'COUNT',
              100,
            );
            cursor = nextCursor;
            if (keys.length > 0) {
              await this.redis.del(...keys);
            }
          } while (cursor !== '0');
        } else if (typeof this.redis.keys === 'function') {
          const keys = await this.redis.keys('cache:availability:*');
          if (keys.length > 0) {
            await this.redis.del(...keys);
          }
        }
      } catch (err) {
        this.logger.warn(`Error al invalidar cache tras cancelación: ${(err as Error).message}`);
      }
    }

    return {
      id: citaCancelada.id,
      code: citaCancelada.codigo,
      status: citaCancelada.estado,
      cancellationReason: citaCancelada.motivoCancelacion ?? input.reason,
      cancelledAt: (citaCancelada.canceladoEn ?? now).toISOString(),
    };
  }
}
