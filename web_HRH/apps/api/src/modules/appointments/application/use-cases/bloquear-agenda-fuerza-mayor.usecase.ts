import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import type Redis from 'ioredis';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { REDIS } from '../../../../shared/redis/redis.module';
import type { BlockScheduleInput, BlockScheduleResponse } from '@hhrh/contracts';
import type { AgendaUnitOfWork } from '../ports/agenda-unit-of-work.port';

@Injectable()
export class BloquearAgendaFuerzaMayorUseCase {
  constructor(
    @Inject('AgendaUnitOfWork') private readonly unitOfWork: AgendaUnitOfWork,
    @Optional() @Inject(REDIS) private readonly redis?: Redis,
  ) {}

  async ejecutar(input: BlockScheduleInput, actorUserId: string): Promise<BlockScheduleResponse> {
    const response = await this.unitOfWork.execute(input.doctorId, async (tx) => {
    const doctor = await tx.disponibilidad.findDoctorById(input.doctorId);
    if (!doctor) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'El médico especificado no existe.');
    }

    const [yyyyStr, mmStr, ddStr] = input.date.split('-');
    const yyyy = Number(yyyyStr);
    const mm = Number(mmStr);
    const dd = Number(ddStr);

    if (isNaN(yyyy) || isNaN(mm) || isNaN(dd) || yyyy < 2024 || mm < 1 || mm > 12 || dd < 1 || dd > 31) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Formato de fecha inválido. Se espera "YYYY-MM-DD".',
      );
    }

    // 1. Verificar si ya existe un bloqueo activo en esa fecha
    const yaBloqueado = await tx.disponibilidad.isDoctorBlockedOnDate(input.doctorId, input.date);
    if (yaBloqueado) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        `La agenda del profesional médico ya se encuentra bloqueada activamente para la fecha ${input.date}.`,
      );
    }

    // 2. Persistir el bloqueo formalmente para impedir nuevas reservas
    await tx.disponibilidad.createScheduleBlock({
      id: randomUUID(),
      doctorId: input.doctorId,
      date: input.date,
      reason: input.reason,
      blockedByUserId: actorUserId,
    });

    // 3. Delimitar la jornada en zona horaria institucional America/Lima (UTC-5)
    const startOfDay = new Date(`${input.date}T00:00:00.000-05:00`);
    const endOfDay = new Date(`${input.date}T23:59:59.999-05:00`);

    // 4. Cancelar masivamente citas activas afectadas
    const citasAfectadas = await tx.citas.findActiveByDoctorAndDate(
      input.doctorId,
      startOfDay,
      endOfDay,
    );

    if (citasAfectadas.length > 0) {
      const ids = citasAfectadas.map((c) => c.id);
      await tx.citas.cancelBatch(ids, input.reason, actorUserId);

      // 5. Encolar eventos Outbox transaccionalmente para cada paciente afectado
      for (const cita of citasAfectadas) {
        await tx.outbox.enqueue('APPOINTMENT_CANCELLED_BY_HOSPITAL', {
          appointmentId: cita.id,
          appointmentCode: cita.codigo,
          patientId: cita.pacienteId,
          doctorId: doctor.id,
          doctorName: doctor.fullName,
          specialtyName: doctor.specialtyName,
          date: input.date,
          dateTime: cita.fechaHora.toISOString(),
          reason: input.reason,
          notice:
            'Su cita fue cancelada por razones de fuerza mayor o indisponibilidad médica institucional. Puede reprogramar su cita sin ninguna penalidad.',
        });
      }
    }

    // 6. Auditoría inmutable append-only
    await tx.auditoria.append({
      tipoEvento: 'SCHEDULE_BLOCKED_BY_HOSPITAL',
      actorUsuarioId: actorUserId,
      actorRoles: ['ADMINISTRADOR'],
      accion: 'BLOCK_SCHEDULE',
      recursoTipo: 'APPOINTMENT',
      recursoId: input.doctorId,
      resultado: 'SUCCESS',
      ipOrigen: '127.0.0.1',
      userAgent: null,
      metadata: {
        doctorId: input.doctorId,
        doctorName: doctor.fullName,
        date: input.date,
        reason: input.reason,
        affectedAppointmentsCount: citasAfectadas.length,
      },
    });

    return {
      doctorId: input.doctorId,
      date: input.date,
      reason: input.reason,
      affectedAppointmentsCount: citasAfectadas.length,
      message: `Agenda bloqueada exitosamente para la fecha ${input.date}. Se cancelaron institucionalmente ${citasAfectadas.length} cita(s) y se encolaron los avisos asistenciales correspondientes.`,
    };
    });

    if (this.redis) {
      try {
        const keys = await this.redis.keys('cache:availability:*');
        if (keys.length > 0) {
          await this.redis.del(...keys);
        }
      } catch {
        // La invalidación de cache no debe revertir el bloqueo ya confirmado en BD.
      }
    }

    return response;
  }
}
