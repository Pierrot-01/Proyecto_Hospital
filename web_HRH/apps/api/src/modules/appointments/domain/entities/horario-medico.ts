import { construirInstanteHospital, extraerHoraHospital } from '../services/hospital-time';

export interface HorarioMedicoProps {
  id: string;
  medicoId: string;
  diaSemana: number; // 1 (Lunes) a 7 (Domingo)
  horaInicio: string; // formato "HH:mm", ej. "07:30"
  horaFin: string; // formato "HH:mm", ej. "13:00"
  duracionMinutos: number; // ej. 20 o 30
  consultorio: string;
  activo: boolean;
}

export class HorarioMedico {
  private props: HorarioMedicoProps;

  constructor(props: HorarioMedicoProps) {
    if (props.diaSemana < 1 || props.diaSemana > 7) {
      throw new Error('Día de semana inválido. Debe estar entre 1 (Lunes) y 7 (Domingo).');
    }
    if (props.duracionMinutos <= 0) {
      throw new Error('La duración de cada cupo en minutos debe ser mayor a cero.');
    }
    this.props = { ...props };
  }

  get id(): string {
    return this.props.id;
  }

  get medicoId(): string {
    return this.props.medicoId;
  }

  get diaSemana(): number {
    return this.props.diaSemana;
  }

  get horaInicio(): string {
    return this.props.horaInicio;
  }

  get horaFin(): string {
    return this.props.horaFin;
  }

  get duracionMinutos(): number {
    return this.props.duracionMinutos;
  }

  get consultorio(): string {
    return this.props.consultorio;
  }

  get activo(): boolean {
    return this.props.activo;
  }

  public generarCuposParaFecha(fechaBase: Date | string): Date[] {
    if (!this.props.activo) {
      return [];
    }

    const { fechaIso, diaSemanaIso } =
      typeof fechaBase === 'string'
        ? extraerHoraHospital(construirInstanteHospital(fechaBase, '12:00'))
        : extraerHoraHospital(fechaBase);

    if (diaSemanaIso !== this.props.diaSemana) {
      return [];
    }

    const [startH, startM] = this.props.horaInicio.split(':').map(Number);
    const [endH, endM] = this.props.horaFin.split(':').map(Number);

    if (startH === undefined || startM === undefined || endH === undefined || endM === undefined) {
      return [];
    }

    const startTotalMin = startH * 60 + startM;
    const endTotalMin = endH * 60 + endM;

    const cupos: Date[] = [];
    let currentMin = startTotalMin;

    while (currentMin + this.props.duracionMinutos <= endTotalMin) {
      const h = String(Math.floor(currentMin / 60)).padStart(2, '0');
      const m = String(currentMin % 60).padStart(2, '0');

      cupos.push(construirInstanteHospital(fechaIso, `${h}:${m}`));
      currentMin += this.props.duracionMinutos;
    }

    return cupos;
  }

  public toJSON(): HorarioMedicoProps {
    return { ...this.props };
  }
}
