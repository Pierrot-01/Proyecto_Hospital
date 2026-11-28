export const ZONA_HORARIA_HOSPITAL = 'America/Lima';
const OFFSET_HOSPITAL_LIMA = '-05:00';

export interface HoraLocalHospital {
  diaSemanaIso: number; // 1 = Lunes, ..., 7 = Domingo
  horaMinuto: string; // 'HH:mm' en formato 24h
  fechaIso: string; // 'YYYY-MM-DD'
  minutosDesdeMedianoche: number;
  segundos: number;
  milisegundos: number;
}

/**
 * Convierte un timestamp absoluto (UTC) a la hora local hospitalaria (America/Lima, UTC-5),
 * de forma estrictamente determinista e independiente del timezone del sistema o de process.env.TZ.
 */
export function extraerHoraHospital(
  fecha: Date,
  timeZone = ZONA_HORARIA_HOSPITAL,
): HoraLocalHospital {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(fecha);
  const partMap: Record<string, string> = {};
  for (const p of parts) {
    partMap[p.type] = p.value;
  }

  const hour = (partMap['hour'] ?? '00').padStart(2, '0');
  const minute = (partMap['minute'] ?? '00').padStart(2, '0');
  const year = partMap['year'] ?? '1970';
  const month = (partMap['month'] ?? '01').padStart(2, '0');
  const day = (partMap['day'] ?? '01').padStart(2, '0');

  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  const diaSemanaIso = weekdayMap[partMap['weekday'] ?? ''] ?? 1;
  const horaMinuto = `${hour}:${minute}`;
  const fechaIso = `${year}-${month}-${day}`;
  const minutosDesdeMedianoche = Number(hour) * 60 + Number(minute);
  const segundos = fecha.getUTCSeconds();
  const milisegundos = fecha.getUTCMilliseconds();

  return {
    diaSemanaIso,
    horaMinuto,
    fechaIso,
    minutosDesdeMedianoche,
    segundos,
    milisegundos,
  };
}

/**
 * Construye el instante UTC exacto correspondiente a una fecha (YYYY-MM-DD) y hora (HH:mm)
 * en la zona horaria institucional America/Lima (UTC-5, sin horario de verano),
 * completamente independiente de la zona horaria del servidor o de process.env.TZ.
 */
export function construirInstanteHospital(
  fechaIso: string,
  horaMinuto: string,
  segundos = 0,
  milisegundos = 0,
): Date {
  const ss = String(segundos).padStart(2, '0');
  const ms = String(milisegundos).padStart(3, '0');
  const instante = new Date(`${fechaIso}T${horaMinuto}:${ss}.${ms}${OFFSET_HOSPITAL_LIMA}`);
  if (Number.isNaN(instante.getTime())) {
    throw new Error(`Fecha u hora hospitalaria inválida: ${fechaIso} ${horaMinuto}`);
  }
  return instante;
}

/**
 * Devuelve los límites exactos [00:00:00.000, 23:59:59.999] de una fecha calendario en America/Lima.
 */
export function rangoDiaHospital(fechaIso: string): { inicio: Date; fin: Date } {
  return {
    inicio: construirInstanteHospital(fechaIso, '00:00', 0, 0),
    fin: construirInstanteHospital(fechaIso, '23:59', 59, 999),
  };
}

/**
 * Enumera inclusivamente las fechas calendario YYYY-MM-DD entre dateFrom y dateTo
 * usando aritmética calendario UTC pura, sin depender de la zona horaria local.
 */
export function listarFechasIsoHospital(dateFrom: string, dateTo: string): string[] {
  const [fromY = 1970, fromM = 1, fromD = 1] = dateFrom.split('-').map(Number);
  const [toY = 1970, toM = 1, toD = 1] = dateTo.split('-').map(Number);
  const inicioUtc = new Date(Date.UTC(fromY, fromM - 1, fromD));
  const finUtc = new Date(Date.UTC(toY, toM - 1, toD));
  const fechas: string[] = [];

  const cursor = new Date(inicioUtc.getTime());
  while (cursor.getTime() <= finUtc.getTime()) {
    fechas.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return fechas;
}

/**
 * Obtiene la fecha calendario YYYY-MM-DD en la zona horaria institucional America/Lima.
 */
export function fechaIsoHospitalDe(fecha: Date): string {
  return extraerHoraHospital(fecha, ZONA_HORARIA_HOSPITAL).fechaIso;
}
