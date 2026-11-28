import type { AlcanceRepresentacion, Representacion } from '../entities/representacion';

export interface EvaluacionAccesoInput {
  actorUsuarioId: string;
  pacienteId: string;
  alcanceRequerido: AlcanceRepresentacion;
  ahora?: Date;
  representacionesActivas?: readonly Representacion[];
}

export interface ResultadoAccesoPaciente {
  permitido: boolean;
  motivo?: string;
  tipoAcceso?: 'TITULAR' | 'REPRESENTANTE';
}

/**
 * Regla de dominio que evalúa si un usuario tiene autorización para
 * acceder a la información clínica de un paciente (por titularidad o representación).
 */
export class PoliticaAccesoPaciente {
  evaluar(input: EvaluacionAccesoInput): ResultadoAccesoPaciente {
    const {
      actorUsuarioId,
      pacienteId,
      alcanceRequerido,
      ahora = new Date(),
      representacionesActivas = [],
    } = input;

    if (!actorUsuarioId || !pacienteId) {
      return { permitido: false, motivo: 'Identificadores inválidos o ausentes.' };
    }

    // 1. Acceso directo por titularidad (el usuario es el paciente titular)
    if (actorUsuarioId === pacienteId) {
      return {
        permitido: true,
        tipoAcceso: 'TITULAR',
      };
    }

    // 2. Acceso por representación autorizada vigente y con alcance suficiente
    const representacionValida = representacionesActivas.find(
      (rep) =>
        rep.pacienteId === pacienteId &&
        rep.representanteUsuarioId === actorUsuarioId &&
        rep.estaVigente(ahora) &&
        rep.cubreAlcance(alcanceRequerido),
    );

    if (representacionValida) {
      return {
        permitido: true,
        tipoAcceso: 'REPRESENTANTE',
      };
    }

    // 3. Denegación por defecto
    return {
      permitido: false,
      motivo:
        'El usuario no es el titular del recurso ni cuenta con representación vigente para el alcance solicitado.',
    };
  }
}
