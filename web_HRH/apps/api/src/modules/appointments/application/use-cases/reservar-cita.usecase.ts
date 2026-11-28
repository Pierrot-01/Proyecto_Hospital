import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type Redis from 'ioredis';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REDIS } from '../../../../shared/redis/redis.module';
import { Cita, type CanalReserva } from '../../domain/entities/cita';
import { PoliticaReservaCita } from '../../domain/policies/politica-reserva';
import { extraerHoraHospital } from '../../domain/services/hospital-time';
import type { AgendaUnitOfWork } from '../ports/agenda-unit-of-work.port';
import type { DistributedLockPort } from '../ports/distributed-lock.port';

export interface ReservarCitaInput {
  patientId: string;
  doctorId: string;
  specialtyId: string;
  dateTime: string; // ISO 8601
  bookingChannel: CanalReserva;
  actorUserId: string;
  actorRoles: string[];
  ipOrigin: string;
  userAgent?: string | null | undefined;
}

export interface CitaReservadaDto {
  id: string;
  code: string;
  patientId: string;
  doctorId: string;
  specialtyId: string;
  dateTime: string;
  status: string;
  consultorio: string;
  bookingChannel: string;
  createdAt: string;
}

@Injectable()
export class ReservarCitaUseCase {
  private readonly logger = new Logger(ReservarCitaUseCase.name);

  constructor(
    @Inject('AgendaUnitOfWork')
    private readonly unitOfWork: AgendaUnitOfWork,
    @Inject('DistributedLockPort')
    private readonly lockService: DistributedLockPort,
    @Optional()
    @Inject(REDIS)
    private readonly redis?: Redis,
  ) {}

  async execute(input: ReservarCitaInput): Promise<CitaReservadaDto> {
    const fechaHoraCita = new Date(input.dateTime);
    const now = new Date();

    if (isNaN(fechaHoraCita.getTime())) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        HttpStatus.UNPROCESSABLE_ENTITY,
        'La fecha y hora de la cita es inválida.',
      );
    }

    // Exigir que la fecha solicitada corresponda exactamente al inicio de un cupo válido:
    // Segundos y milisegundos deben ser estrictamente cero. Prohibido redondear silenciosamente.
    if (fechaHoraCita.getUTCSeconds() !== 0 || fechaHoraCita.getUTCMilliseconds() !== 0) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        HttpStatus.UNPROCESSABLE_ENTITY,
        'La fecha y hora de la cita debe corresponder exactamente al inicio de un cupo válido (segundos y milisegundos deben ser cero).',
      );
    }

    // 1. Candado Distribuido Redlock en Redis
    const lockKey = `lock:appointment:doctor:${input.doctorId}:slot:${fechaHoraCita.getTime()}`;
    const lock = await this.lockService.acquire(lockKey, 5000);

    if (!lock) {
      this.logger.warn(`Colisión concurrente detectada en cupo ${lockKey}`);
      throw new AppException(
        ERRORES.CONFLICT,
        HttpStatus.CONFLICT,
        'El cupo médico seleccionado está siendo procesado por otra solicitud simultánea. Por favor seleccione otro cupo o intente nuevamente.',
      );
    }

    try {
      const nuevaCita = await this.unitOfWork.execute(input.doctorId, async (tx) => {
        // 2. Verificar si el cupo ya fue reservado (Cero Doble Reserva)
        const citaOcupada = await tx.citas.findActiveByDoctorAndSlot(input.doctorId, fechaHoraCita);
        if (citaOcupada) {
          throw new AppException(
            ERRORES.CONFLICT,
            HttpStatus.CONFLICT,
            'El cupo médico seleccionado ya no se encuentra disponible.',
          );
        }

        // 3. Extraer información horaria determinista en la zona horaria del hospital (America/Lima, UTC-5)
        const infoHospital = extraerHoraHospital(fechaHoraCita);
        const dateStr = infoHospital.fechaIso;
        const horaCita = infoHospital.horaMinuto;

        // 3.1 Verificar si la agenda del médico está bloqueada por fuerza mayor en esa fecha
        const estaBloqueado = await tx.disponibilidad.isDoctorBlockedOnDate(input.doctorId, dateStr);
        if (estaBloqueado) {
          throw new AppException(
            ERRORES.CONFLICT,
            HttpStatus.CONFLICT,
            `La agenda del profesional médico para la fecha ${dateStr} se encuentra bloqueada por razones de fuerza mayor institucional.`,
          );
        }

        // 4. Validar políticas de duplicidad de cita para el paciente
        const citasActivasPaciente = await tx.citas.findActiveByPatientId(input.patientId);
        const citasResumen = citasActivasPaciente.map((c) => ({
          especialidadId: c.especialidadId,
          fechaHora: c.fechaHora,
          estado: c.estado,
        }));

        const validacion = PoliticaReservaCita.validarNuevaReserva(
          citasResumen,
          input.specialtyId,
          fechaHoraCita,
          now,
        );

        if (!validacion.permitida) {
          throw new AppException(
            ERRORES.CONFLICT,
            HttpStatus.CONFLICT,
            validacion.razonRechazo ?? 'No se puede reservar la cita según las políticas del hospital.',
          );
        }

        // 5. Verificar existencia de médico y programación activa en turnos
        const doctor = await tx.disponibilidad.findDoctorById(input.doctorId);
        if (!doctor) {
          throw new AppException(
            ERRORES.NOT_FOUND,
            HttpStatus.NOT_FOUND,
            'El profesional médico seleccionado no fue encontrado.',
          );
        }

        const schedules = await tx.disponibilidad.findSchedules({ doctorId: input.doctorId });
        const schedulesDelDia = schedules.filter((s) => s.dayOfWeek === infoHospital.diaSemanaIso);

        if (schedulesDelDia.length === 0) {
          throw new AppException(
            ERRORES.VALIDATION_ERROR,
            HttpStatus.UNPROCESSABLE_ENTITY,
            'El profesional médico no cuenta con turnos de atención programados para el día seleccionado.',
          );
        }

        // Seleccionar el turno que efectivamente contiene el horario solicitado
        const scheduleCorrespondiente = schedulesDelDia.find(
          (s) => horaCita >= s.startTime && horaCita < s.endTime,
        );

        if (!scheduleCorrespondiente) {
          throw new AppException(
            ERRORES.VALIDATION_ERROR,
            HttpStatus.UNPROCESSABLE_ENTITY,
            `La hora solicitada (${horaCita}) se encuentra fuera del turno programado del médico para el día seleccionado.`,
          );
        }

        // Validar que el cupo coincida con un intervalo válido dentro del turno según slotDurationMinutes
        const [startH, startM] = scheduleCorrespondiente.startTime.split(':').map(Number);
        const startMinutos = (startH ?? 0) * 60 + (startM ?? 0);
        const offsetMinutos = infoHospital.minutosDesdeMedianoche - startMinutos;
        const slotDuration = scheduleCorrespondiente.slotDurationMinutes > 0
          ? scheduleCorrespondiente.slotDurationMinutes
          : 20;

        if (offsetMinutos < 0 || offsetMinutos % slotDuration !== 0) {
          throw new AppException(
            ERRORES.VALIDATION_ERROR,
            HttpStatus.UNPROCESSABLE_ENTITY,
            `La hora solicitada (${horaCita}) no coincide con un intervalo de cita válido (${slotDuration} min) para el turno (${scheduleCorrespondiente.startTime} - ${scheduleCorrespondiente.endTime}).`,
          );
        }

        // Validar que la cita completa no exceda el fin del turno programado
        const [endH, endM] = scheduleCorrespondiente.endTime.split(':').map(Number);
        const endMinutos = (endH ?? 0) * 60 + (endM ?? 0);
        if (infoHospital.minutosDesdeMedianoche + slotDuration > endMinutos) {
          throw new AppException(
            ERRORES.VALIDATION_ERROR,
            HttpStatus.UNPROCESSABLE_ENTITY,
            `La cita supera el fin del turno programado (${scheduleCorrespondiente.endTime}).`,
          );
        }

        const consultorio = scheduleCorrespondiente.consultorio;

        // 6. Generar código único correlativo y entidad Cita
        const codigo = await tx.citas.getNextCodeSequence();
        const id = randomUUID();

        const cita = new Cita({
          id,
          codigo,
          pacienteId: input.patientId,
          medicoId: input.doctorId,
          especialidadId: input.specialtyId,
          fechaHora: fechaHoraCita,
          estado: 'RESERVADA',
          consultorio,
          canalReserva: input.bookingChannel,
          reservadoPorUsuarioId: input.actorUserId,
          creadoEn: now,
          actualizadoEn: now,
        });

        // 7. Persistir cita dentro de la transacción PostgreSQL (T046)
        await tx.citas.save(cita);

        // 8. Encolar evento APPOINTMENT_CONFIRMED en Outbox en la misma transacción (T046)
        await tx.outbox.enqueue('APPOINTMENT_CONFIRMED', {
          appointmentId: cita.id,
          appointmentCode: cita.codigo,
          patientId: cita.pacienteId,
          doctorId: cita.medicoId,
          doctorName: doctor.fullName,
          specialtyId: cita.especialidadId,
          specialtyName: doctor.specialtyName,
          dateTime: cita.fechaHora.toISOString(),
          consultorio: cita.consultorio,
          bookingChannel: cita.canalReserva,
          actorUserId: input.actorUserId,
        });

        // 9. Registro de Auditoría Inmutable en la misma transacción (T046)
        await tx.auditoria.append({
          tipoEvento: 'APPOINTMENT_BOOKED',
          actorUsuarioId: input.actorUserId,
          actorRoles: input.actorRoles,
          accion: 'RESERVAR_CITA',
          recursoTipo: 'APPOINTMENT',
          recursoId: cita.id,
          resultado: 'SUCCESS',
          ipOrigen: input.ipOrigin,
          userAgent: input.userAgent ?? null,
          metadata: {
            codigo: cita.codigo,
            pacienteId: cita.pacienteId,
            medicoId: cita.medicoId,
            especialidadId: cita.especialidadId,
            fechaHora: cita.fechaHora.toISOString(),
            canal: cita.canalReserva,
          },
        });

        return cita;
      });

      // 10. Invalidar cache de disponibilidad en Redis usando SCAN no bloqueante tras confirmar la transacción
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
          this.logger.warn(`Error al invalidar cache de disponibilidad: ${(err as Error).message}`);
        }
      }

      return {
        id: nuevaCita.id,
        code: nuevaCita.codigo,
        patientId: nuevaCita.pacienteId,
        doctorId: nuevaCita.medicoId,
        specialtyId: nuevaCita.especialidadId,
        dateTime: nuevaCita.fechaHora.toISOString(),
        status: nuevaCita.estado,
        consultorio: nuevaCita.consultorio,
        bookingChannel: nuevaCita.canalReserva,
        createdAt: nuevaCita.creadoEn.toISOString(),
      };
    } finally {
      await lock.release();
    }
  }
}
