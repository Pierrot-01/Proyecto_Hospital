import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type Redis from 'ioredis';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REDIS } from '../../../../shared/redis/redis.module';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type {
  ConfigureScheduleInput,
  ListSchedulesQuery,
  ScheduleResponse,
} from '@hhrh/contracts';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';
import { HorarioMedico } from '../../domain/entities/horario-medico';
import { PoliticaSolapamientoHorario } from '../../domain/policies/politica-solapamiento';
import { RangoHorario } from '../../domain/value-objects/rango-horario';

@Injectable()
export class ConfigurarAgendaSemanalUseCase {
  constructor(
    @Inject('DisponibilidadRepository')
    private readonly repo: DisponibilidadRepository,
    @Inject('AuditoriaServicePort')
    private readonly auditService: AuditoriaServicePort,
    @Optional()
    @Inject(REDIS)
    private readonly redis?: Redis,
  ) {}

  async ejecutar(
    input: ConfigureScheduleInput,
    actorUserId: string,
    actorRoles: string[] = ['ADMINISTRADOR'],
  ): Promise<ScheduleResponse> {
    const doctor = await this.repo.findDoctorById(input.doctorId);
    if (!doctor || !doctor.active) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'El médico especificado no existe o no se encuentra habilitado para programación de agendas.',
      );
    }

    try {
      new RangoHorario(input.startTime, input.endTime, input.slotDurationMinutes);
    } catch (error) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        error instanceof Error ? error.message : 'Rango horario o duración de cupo inválido.',
      );
    }

    const horariosExistentes = await this.repo.findAllSchedules();
    const colision = PoliticaSolapamientoHorario.verificar(
      {
        doctorId: input.doctorId,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        consultorio: input.consultorio,
      },
      horariosExistentes,
    );

    if (colision) {
      throw new AppException(ERRORES.CONFLICT, 409, colision.mensaje);
    }

    const id = randomUUID();
    const horario = new HorarioMedico({
      id,
      medicoId: input.doctorId,
      diaSemana: input.dayOfWeek,
      horaInicio: input.startTime,
      horaFin: input.endTime,
      duracionMinutos: input.slotDurationMinutes,
      consultorio: input.consultorio,
      activo: true,
    });

    await this.repo.createSchedule({
      id: horario.id,
      doctorId: horario.medicoId,
      dayOfWeek: horario.diaSemana,
      startTime: horario.horaInicio,
      endTime: horario.horaFin,
      slotDurationMinutes: horario.duracionMinutos,
      consultorio: horario.consultorio,
      active: horario.activo,
    });

    if (this.redis) {
      try {
        const keys = await this.redis.keys('cache:availability:*');
        if (keys.length > 0) {
          await this.redis.del(...keys);
        }
      } catch {
        // La invalidación de cache no revierte el horario creado en BD.
      }
    }

    await this.auditService.append({
      tipoEvento: 'SCHEDULE_CREATED',
      actorUsuarioId: actorUserId,
      actorRoles,
      accion: 'CREATE_SCHEDULE',
      recursoTipo: 'APPOINTMENT',
      recursoId: horario.id,
      resultado: 'SUCCESS',
      ipOrigen: '127.0.0.1',
      userAgent: null,
      metadata: {
        doctorId: horario.medicoId,
        dayOfWeek: horario.diaSemana,
        startTime: horario.horaInicio,
        endTime: horario.horaFin,
        consultorio: horario.consultorio,
        slotDurationMinutes: horario.duracionMinutos,
      },
    });

    return {
      id: horario.id,
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      cmpNumber: doctor.cmpNumber,
      specialtyId: doctor.specialtyId,
      specialtyName: doctor.specialtyName,
      dayOfWeek: horario.diaSemana,
      startTime: horario.horaInicio,
      endTime: horario.horaFin,
      slotDurationMinutes: horario.duracionMinutos,
      consultorio: horario.consultorio,
      active: horario.activo,
      createdAt: new Date().toISOString(),
    };
  }

  async listar(filter?: ListSchedulesQuery): Promise<ScheduleResponse[]> {
    const horarios = await this.repo.findAllSchedules(filter);
    return horarios.map((h) => ({
      id: h.scheduleId,
      doctorId: h.doctorId,
      doctorName: h.doctorName,
      cmpNumber: h.cmpNumber,
      specialtyId: h.specialtyId,
      specialtyName: h.specialtyName,
      dayOfWeek: h.dayOfWeek,
      startTime: h.startTime,
      endTime: h.endTime,
      slotDurationMinutes: h.slotDurationMinutes,
      consultorio: h.consultorio,
      active: true,
      createdAt: new Date().toISOString(),
    }));
  }
}
