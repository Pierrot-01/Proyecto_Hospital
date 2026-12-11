import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../../../shared/redis/redis.module';
import { HorarioMedico } from '../../domain/entities/horario-medico';
import {
  listarFechasIsoHospital,
  rangoDiaHospital,
} from '../../domain/services/hospital-time';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';

export interface ConsultarDisponibilidadInput {
  specialtyId?: string | undefined;
  doctorId?: string | undefined;
  dateFrom: string; // "YYYY-MM-DD"
  dateTo: string; // "YYYY-MM-DD"
}

export interface CupoDisponibleDto {
  doctorId: string;
  doctorName: string;
  cmpNumber: string;
  specialtyId: string;
  specialtyName: string;
  dateTime: string;
  consultorio: string;
  durationMinutes: number;
}

export interface ConsultarDisponibilidadResultado {
  slots: CupoDisponibleDto[];
  total: number;
}

@Injectable()
export class ConsultarDisponibilidadUseCase {
  private readonly logger = new Logger(ConsultarDisponibilidadUseCase.name);

  constructor(
    @Inject('DisponibilidadRepository')
    private readonly disponibilidadRepo: DisponibilidadRepository,
    @Optional()
    @Inject(REDIS)
    private readonly redis?: Redis,
  ) {}

  async execute(input: ConsultarDisponibilidadInput): Promise<ConsultarDisponibilidadResultado> {
    const cacheKey = `cache:availability:${input.specialtyId ?? 'all'}:${input.doctorId ?? 'all'}:${input.dateFrom}:${input.dateTo}`;

    if (this.redis) {
      try {
        const cached = await this.redis.get(cacheKey);
        if (cached) {
          return JSON.parse(cached) as ConsultarDisponibilidadResultado;
        }
      } catch (err) {
        this.logger.warn(`Error al leer cache de disponibilidad: ${(err as Error).message}`);
      }
    }

    // Single-flight: si llegan muchas consultas iguales mientras la caché está vacía (por ejemplo,
    // justo al vencer), solo la primera calcula; las demás esperan ese mismo resultado.
    const enCurso = ConsultarDisponibilidadUseCase.calculosEnCurso.get(cacheKey);
    if (enCurso) return enCurso;
    const calculo = this.calcularYGuardar(input, cacheKey).finally(() => {
      ConsultarDisponibilidadUseCase.calculosEnCurso.delete(cacheKey);
    });
    ConsultarDisponibilidadUseCase.calculosEnCurso.set(cacheKey, calculo);
    return calculo;
  }

  private static readonly calculosEnCurso = new Map<string, Promise<ConsultarDisponibilidadResultado>>();

  private async calcularYGuardar(
    input: ConsultarDisponibilidadInput,
    cacheKey: string,
  ): Promise<ConsultarDisponibilidadResultado> {
    const schedules = await this.disponibilidadRepo.findSchedules({
      specialtyId: input.specialtyId,
      doctorId: input.doctorId,
    });

    if (schedules.length === 0) {
      return { slots: [], total: 0 };
    }

    const { inicio: startDate } = rangoDiaHospital(input.dateFrom);
    const { fin: endDate } = rangoDiaHospital(input.dateTo);
    const fechasEnRango = listarFechasIsoHospital(input.dateFrom, input.dateTo);
    const now = new Date();

    const slotsMap = new Map<string, CupoDisponibleDto>();
    const ocupadosPorMedico = new Map<string, Set<number>>();
    const bloqueosPorMedico = new Map<string, Set<string>>();

    // Evitar consultas N+1 cuando un médico tiene múltiples filas de turnos semanales
    const doctorIdsUnicos = Array.from(new Set(schedules.map((s) => s.doctorId)));
    await Promise.all(
      doctorIdsUnicos.map(async (doctorId) => {
        const [ocupados, bloqueos] = await Promise.all([
          this.disponibilidadRepo.findOccupiedSlots(doctorId, startDate, endDate),
          typeof this.disponibilidadRepo.findActiveScheduleBlocks === 'function'
            ? this.disponibilidadRepo.findActiveScheduleBlocks(doctorId, input.dateFrom, input.dateTo)
            : Promise.resolve([]),
        ]);
        ocupadosPorMedico.set(doctorId, new Set(ocupados.map((d) => d.getTime())));
        bloqueosPorMedico.set(
          doctorId,
          new Set(bloqueos.filter((b) => b.active).map((b) => b.date)),
        );
      }),
    );

    for (const sched of schedules) {
      const horario = new HorarioMedico({
        id: sched.scheduleId,
        medicoId: sched.doctorId,
        diaSemana: sched.dayOfWeek,
        horaInicio: sched.startTime,
        horaFin: sched.endTime,
        duracionMinutos: sched.slotDurationMinutes,
        consultorio: sched.consultorio,
        activo: true,
      });

      const ocupadosSet = ocupadosPorMedico.get(sched.doctorId) ?? new Set<number>();
      const fechasBloqueadas = bloqueosPorMedico.get(sched.doctorId) ?? new Set<string>();

      // Iterar por cada fecha calendario en zona institucional America/Lima
      for (const fechaIso of fechasEnRango) {
        if (fechasBloqueadas.has(fechaIso)) {
          continue;
        }

        const cuposDelDia = horario.generarCuposParaFecha(fechaIso);

        for (const slotDate of cuposDelDia) {
          // Solo si es futuro y no ocupado
          if (slotDate.getTime() > now.getTime() && !ocupadosSet.has(slotDate.getTime())) {
            const key = `${sched.doctorId}_${slotDate.toISOString()}`;
            slotsMap.set(key, {
              doctorId: sched.doctorId,
              doctorName: sched.doctorName,
              cmpNumber: sched.cmpNumber,
              specialtyId: sched.specialtyId,
              specialtyName: sched.specialtyName,
              dateTime: slotDate.toISOString(),
              consultorio: sched.consultorio,
              durationMinutes: sched.slotDurationMinutes,
            });
          }
        }
      }
    }

    const availableSlots = Array.from(slotsMap.values()).sort(
      (a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime(),
    );

    const resultado: ConsultarDisponibilidadResultado = {
      slots: availableSlots,
      total: availableSlots.length,
    };

    if (this.redis) {
      try {
        await this.redis.set(cacheKey, JSON.stringify(resultado), 'EX', 60); // 60 segundos TTL
      } catch (err) {
        this.logger.warn(`Error al guardar en cache de disponibilidad: ${(err as Error).message}`);
      }
    }

    return resultado;
  }
}
