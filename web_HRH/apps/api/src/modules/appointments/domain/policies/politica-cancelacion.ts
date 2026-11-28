export interface ResultadoEvaluacionCancelacion {
  permitida: boolean;
  horasRestantes: number;
  razonRechazo?: string;
}

export class PoliticaCancelacionCita {
  public static readonly HORAS_MINIMAS_ANTICIPACION = 24;

  public static evaluar(
    fechaCita: Date,
    fechaActual: Date,
    esPersonalHospitalario = false,
  ): ResultadoEvaluacionCancelacion {
    const diffMs = fechaCita.getTime() - fechaActual.getTime();
    const horasRestantes = diffMs / (1000 * 60 * 60);

    if (horasRestantes < 0) {
      return {
        permitida: false,
        horasRestantes,
        razonRechazo: 'No es posible cancelar una cita que ya ocurrió o está en curso.',
      };
    }

    if (esPersonalHospitalario) {
      return {
        permitida: true,
        horasRestantes,
      };
    }

    if (horasRestantes < this.HORAS_MINIMAS_ANTICIPACION) {
      return {
        permitida: false,
        horasRestantes,
        razonRechazo: `Las citas solo pueden ser canceladas por el paciente o su representante con al menos ${this.HORAS_MINIMAS_ANTICIPACION} horas de anticipación. Por favor comuníquese con el área de Admisión del hospital.`,
      };
    }

    return {
      permitida: true,
      horasRestantes,
    };
  }
}
