import { Inject, Injectable, Optional } from '@nestjs/common';
import type Redis from 'ioredis';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REDIS } from '../../../../shared/redis/redis.module';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';

export interface UnblockScheduleInput {
  doctorId: string;
  date: string; // YYYY-MM-DD
}

export interface UnblockScheduleResponse {
  doctorId: string;
  date: string;
  unblocked: boolean;
  message: string;
}

@Injectable()
export class DesbloquearAgendaUseCase {
  constructor(
    @Inject('DisponibilidadRepository')
    private readonly repo: DisponibilidadRepository,
    @Inject('AuditoriaServicePort')
    private readonly auditService: AuditoriaServicePort,
    @Optional()
    @Inject(REDIS)
    private readonly redis?: Redis,
  ) {}

  async ejecutar(input: UnblockScheduleInput, actorUserId: string): Promise<UnblockScheduleResponse> {
    const doctor = await this.repo.findDoctorById(input.doctorId);
    if (!doctor) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El médico especificado no existe.');
    }

    const estaBloqueado = await this.repo.isDoctorBlockedOnDate(input.doctorId, input.date);
    if (!estaBloqueado) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        404,
        `No existe un bloqueo de agenda activo para el médico en la fecha ${input.date}.`,
      );
    }

    await this.repo.unblockSchedule(input.doctorId, input.date, actorUserId);

    if (this.redis) {
      try {
        const keys = await this.redis.keys('cache:availability:*');
        if (keys.length > 0) {
          await this.redis.del(...keys);
        }
      } catch {
        // La invalidación de cache no revierte el desbloqueo confirmado en BD.
      }
    }

    await this.auditService.append({
      tipoEvento: 'SCHEDULE_UNBLOCKED_BY_HOSPITAL',
      actorUsuarioId: actorUserId,
      actorRoles: ['ADMINISTRADOR'],
      accion: 'UNBLOCK_SCHEDULE',
      recursoTipo: 'APPOINTMENT',
      recursoId: input.doctorId,
      resultado: 'SUCCESS',
      ipOrigen: '127.0.0.1',
      userAgent: null,
      metadata: {
        doctorId: input.doctorId,
        doctorName: doctor.fullName,
        date: input.date,
      },
    });

    return {
      doctorId: input.doctorId,
      date: input.date,
      unblocked: true,
      message: `Agenda del médico reactivada exitosamente para la fecha ${input.date}. Los cupos asistenciales vuelven a estar disponibles para reserva.`,
    };
  }
}
