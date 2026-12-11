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

/** Fecha completa en la zona del hospital, por ejemplo «Viernes, 11 de diciembre de 2026». */
export function fechaLargaHospital(dateTime: string): string {
  return conMayusculaInicial(
    new Intl.DateTimeFormat('es-PE', {
      timeZone: ZONA_HOSPITAL,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(dateTime)),
  );
}

/** Día del turno (AAAA-MM-DD) en la zona del hospital, para agrupar horarios. */
export function claveDiaHospital(dateTime: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HOSPITAL,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(dateTime));
}

/** Pone en mayúscula solo la primera letra («jue., 10 dic.» → «Jue., 10 dic.»). */
export function conMayusculaInicial(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase('es-PE') + texto.slice(1);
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
