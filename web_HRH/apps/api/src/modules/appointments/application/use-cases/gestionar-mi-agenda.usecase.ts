import { Inject, Injectable, Optional } from '@nestjs/common';
import type Redis from 'ioredis';
import type {
  ConfigureMyScheduleInput,
  MyDoctorProfile,
  ScheduleResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REDIS } from '../../../../shared/redis/redis.module';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';
import { ConfigurarAgendaSemanalUseCase } from './configurar-agenda-semanal.usecase';

/**
 * El médico gestiona su propia agenda semanal desde el portal.
 * El médico se identifica por su sesión: nunca puede tocar la agenda de otro médico.
 * La especialidad no se cambia aquí: la asigna el administrador al registrar al médico,
 * porque define qué estudios puede informar y validar.
 */
@Injectable()
export class GestionarMiAgendaUseCase {
  constructor(
    @Inject('DisponibilidadRepository')
    private readonly repo: DisponibilidadRepository,
    @Inject(ConfigurarAgendaSemanalUseCase)
    private readonly configurarAgenda: ConfigurarAgendaSemanalUseCase,
    @Inject('AuditoriaServicePort')
    private readonly auditService: AuditoriaServicePort,
    @Optional()
    @Inject(REDIS)
    private readonly redis?: Redis,
  ) {}

  private async medicoDe(userId: string) {
    const doctor = await this.repo.findDoctorByUserId(userId);
    if (!doctor) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        404,
        'Su cuenta no está registrada como médico. Solicite al administrador que lo registre con su especialidad.',
      );
    }
    return doctor;
  }

  async perfil(userId: string): Promise<MyDoctorProfile> {
    const d = await this.medicoDe(userId);
    return {
      doctorId: d.id,
      fullName: d.fullName,
      cmpNumber: d.cmpNumber,
      specialtyId: d.specialtyId,
      specialtyName: d.specialtyName,
      active: d.active ?? true,
    };
  }

  async listar(userId: string): Promise<ScheduleResponse[]> {
    const d = await this.medicoDe(userId);
    const horarios = await this.configurarAgenda.listar({ doctorId: d.id, page: 1, pageSize: 100 });
    return horarios.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  }

  async agregar(userId: string, roles: string[], input: ConfigureMyScheduleInput): Promise<ScheduleResponse> {
    const d = await this.medicoDe(userId);
    return this.configurarAgenda.ejecutar({ ...input, doctorId: d.id }, userId, roles);
  }

  async quitar(userId: string, roles: string[], scheduleId: string): Promise<void> {
    const d = await this.medicoDe(userId);
    const ok = await this.repo.deactivateSchedule(scheduleId, d.id);
    if (!ok) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El horario no existe o no pertenece a su agenda.');
    }
    if (this.redis) {
      try {
        const keys = await this.redis.keys('cache:availability:*');
        if (keys.length > 0) await this.redis.del(...keys);
      } catch {
        // La invalidación de caché no revierte la desactivación.
      }
    }
    await this.auditService.append({
      tipoEvento: 'SCHEDULE_DEACTIVATED',
      actorUsuarioId: userId,
      actorRoles: roles,
      accion: 'DEACTIVATE_SCHEDULE',
      recursoTipo: 'APPOINTMENT',
      recursoId: scheduleId,
      resultado: 'SUCCESS',
      ipOrigen: '127.0.0.1',
      userAgent: null,
      metadata: { doctorId: d.id },
    });
  }
}
