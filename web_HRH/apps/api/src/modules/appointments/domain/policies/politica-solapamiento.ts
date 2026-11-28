import { RangoHorario } from '../value-objects/rango-horario';

export interface HorarioExistente {
  scheduleId?: string;
  doctorId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  consultorio: string;
}

export interface SolapamientoError {
  tipo: 'MEDICO_SOLAPADO' | 'CONSULTORIO_OCUPADO';
  mensaje: string;
}

export class PoliticaSolapamientoHorario {
  /**
   * Valida matemáticamente que una nueva propuesta de agenda no colisione
   * con ningún turno existente para el mismo médico ni en el mismo consultorio físico.
   * Dos intervalos colisionan si: max(start1, start2) < min(end1, end2).
   */
  public static verificar(
    propuesta: {
      doctorId: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      consultorio: string;
      scheduleIdToExclude?: string;
    },
    existentes: HorarioExistente[],
  ): SolapamientoError | null {
    const rangoPropuesto = new RangoHorario(propuesta.startTime, propuesta.endTime);
    const consultorioNormalizado = propuesta.consultorio.trim().toLowerCase();

    for (const item of existentes) {
      if (propuesta.scheduleIdToExclude && item.scheduleId === propuesta.scheduleIdToExclude) {
        continue;
      }

      if (item.dayOfWeek !== propuesta.dayOfWeek) {
        continue;
      }

      const rangoExistente = new RangoHorario(item.startTime, item.endTime);
      const haySolapamiento = rangoPropuesto.solapaCon(rangoExistente);

      if (haySolapamiento) {
        if (item.doctorId === propuesta.doctorId) {
          return {
            tipo: 'MEDICO_SOLAPADO',
            mensaje: `El médico ya cuenta con un turno programado en ese día y horario (${item.startTime} - ${item.endTime}) en ${item.consultorio}.`,
          };
        }

        if (item.consultorio.trim().toLowerCase() === consultorioNormalizado) {
          return {
            tipo: 'CONSULTORIO_OCUPADO',
            mensaje: `El consultorio físico "${propuesta.consultorio}" ya se encuentra asignado a otro médico en ese horario (${item.startTime} - ${item.endTime}).`,
          };
        }
      }
    }

    return null;
  }
}
