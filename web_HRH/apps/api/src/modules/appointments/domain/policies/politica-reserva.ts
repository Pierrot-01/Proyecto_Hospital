export interface CitaResumenParaPolitica {
  especialidadId: string;
  fechaHora: Date;
  estado: string;
}

export interface ResultadoValidacionReserva {
  permitida: boolean;
  razonRechazo?: string;
}

export class PoliticaReservaCita {
  public static validarNuevaReserva(
    citasExistentes: CitaResumenParaPolitica[],
    nuevaEspecialidadId: string,
    nuevaFechaHora: Date,
    fechaActual: Date,
  ): ResultadoValidacionReserva {
    if (nuevaFechaHora.getTime() <= fechaActual.getTime()) {
      return {
        permitida: false,
        razonRechazo: 'No se pueden reservar citas en fechas u horas pasadas.',
      };
    }

    const nuevaFechaStr = nuevaFechaHora.toISOString().split('T')[0];

    for (const cita of citasExistentes) {
      if (cita.estado !== 'RESERVADA') {
        continue;
      }

      // 1. Cruce exacto de horario (no puede estar en dos consultorios a la vez)
      if (cita.fechaHora.getTime() === nuevaFechaHora.getTime()) {
        return {
          permitida: false,
          razonRechazo: 'El paciente ya cuenta con otra cita programada exactamente en el mismo horario.',
        };
      }

      // 2. Mismo día y misma especialidad
      const citaFechaStr = cita.fechaHora.toISOString().split('T')[0];
      if (citaFechaStr === nuevaFechaStr && cita.especialidadId === nuevaEspecialidadId) {
        return {
          permitida: false,
          razonRechazo: 'El paciente ya tiene una cita reservada para esta especialidad en la misma fecha.',
        };
      }
    }

    return {
      permitida: true,
    };
  }
}
