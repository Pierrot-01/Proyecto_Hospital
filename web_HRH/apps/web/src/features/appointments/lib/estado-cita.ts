import type { AppointmentResponse } from '@hhrh/contracts';

const ZONA_HOSPITAL = 'America/Lima';

/** Hora de la cita en la zona del hospital (el API envía instantes en UTC). */
export function horaHospital(dateTime: string): string {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: ZONA_HOSPITAL,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(dateTime));
}

/** Fecha de la cita en la zona del hospital, por ejemplo «mié., 10 dic. 2026». */
export function fechaHospital(dateTime: string): string {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: ZONA_HOSPITAL,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(dateTime));
}

const ETIQUETAS: Record<AppointmentResponse['status'], string> = {
  RESERVADA: 'Reservada',
  CANCELADA: 'Cancelada',
  CANCELADA_HOSPITAL: 'Cancelada por el hospital',
  ATENDIDA: 'Atendida',
  AUSENTE: 'No asistió',
};

export interface EstadoVisibleCita {
  etiqueta: string;
  /** Reservada y con fecha futura: es la única que admite boleta vigente y cancelación. */
  vigente: boolean;
  /** Reservada pero su fecha ya pasó (aún no se registró la atención). */
  fechaPasada: boolean;
}

export function estadoVisible(
  cita: Pick<AppointmentResponse, 'status' | 'dateTime'>,
  ahora: Date = new Date(),
): EstadoVisibleCita {
  const fechaPasada =
    cita.status === 'RESERVADA' && new Date(cita.dateTime).getTime() <= ahora.getTime();
  return {
    etiqueta: fechaPasada ? 'Fecha pasada' : ETIQUETAS[cita.status],
    vigente: cita.status === 'RESERVADA' && !fechaPasada,
    fechaPasada,
  };
}

/** Primero las vigentes (la más próxima arriba); después el historial (la más reciente arriba). */
export function ordenarCitas<T extends Pick<AppointmentResponse, 'status' | 'dateTime'>>(
  citas: readonly T[],
  ahora: Date = new Date(),
): T[] {
  const ms = (c: T): number => new Date(c.dateTime).getTime();
  const vigentes = citas.filter((c) => estadoVisible(c, ahora).vigente).sort((a, b) => ms(a) - ms(b));
  const historial = citas.filter((c) => !estadoVisible(c, ahora).vigente).sort((a, b) => ms(b) - ms(a));
  return [...vigentes, ...historial];
}
