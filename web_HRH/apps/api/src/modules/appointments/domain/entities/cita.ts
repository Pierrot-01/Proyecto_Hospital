export type EstadoCita =
  | 'RESERVADA'
  | 'CANCELADA'
  | 'CANCELADA_HOSPITAL'
  | 'ATENDIDA'
  | 'AUSENTE';

export type CanalReserva = 'WEB' | 'VENTANILLA';

export interface CitaProps {
  id: string;
  codigo: string;
  pacienteId: string;
  medicoId: string;
  especialidadId: string;
  fechaHora: Date;
  estado: EstadoCita;
  consultorio: string;
  canalReserva: CanalReserva;
  reservadoPorUsuarioId: string;
  motivoCancelacion?: string | null;
  canceladoEn?: Date | null;
  canceladoPorUsuarioId?: string | null;
  creadoEn: Date;
  actualizadoEn: Date;
  version?: number;
}

export class Cita {
  private props: CitaProps;

  constructor(props: CitaProps) {
    if (!props.id || !props.codigo || !props.pacienteId || !props.medicoId || !props.especialidadId) {
      throw new Error('Propiedades obligatorias de cita faltantes.');
    }
    this.props = {
      ...props,
      version: props.version ?? 1,
    };
  }

  get id(): string {
    return this.props.id;
  }

  get codigo(): string {
    return this.props.codigo;
  }

  get pacienteId(): string {
    return this.props.pacienteId;
  }

  get medicoId(): string {
    return this.props.medicoId;
  }

  get especialidadId(): string {
    return this.props.especialidadId;
  }

  get fechaHora(): Date {
    return this.props.fechaHora;
  }

  get estado(): EstadoCita {
    return this.props.estado;
  }

  get consultorio(): string {
    return this.props.consultorio;
  }

  get canalReserva(): CanalReserva {
    return this.props.canalReserva;
  }

  get reservadoPorUsuarioId(): string {
    return this.props.reservadoPorUsuarioId;
  }

  get motivoCancelacion(): string | null | undefined {
    return this.props.motivoCancelacion;
  }

  get canceladoEn(): Date | null | undefined {
    return this.props.canceladoEn;
  }

  get canceladoPorUsuarioId(): string | null | undefined {
    return this.props.canceladoPorUsuarioId;
  }

  get creadoEn(): Date {
    return this.props.creadoEn;
  }

  get actualizadoEn(): Date {
    return this.props.actualizadoEn;
  }

  get version(): number {
    return this.props.version ?? 1;
  }

  public estaActiva(): boolean {
    return this.props.estado === 'RESERVADA';
  }

  public horasHastaCita(fechaReferencia: Date): number {
    const diffMs = this.props.fechaHora.getTime() - fechaReferencia.getTime();
    return diffMs / (1000 * 60 * 60);
  }

  public puedeCancelarsePorPaciente(fechaReferencia: Date, horasMinimasAnticipacion = 24): boolean {
    if (!this.estaActiva()) {
      return false;
    }
    return this.horasHastaCita(fechaReferencia) >= horasMinimasAnticipacion;
  }

  public cancelar(
    motivo: string,
    canceladoPorUsuarioId: string,
    fechaCancelacion: Date,
    esPersonalHospitalario = false,
  ): void {
    if (!this.estaActiva()) {
      throw new Error(`No se puede cancelar una cita con estado ${this.props.estado}.`);
    }

    if (!esPersonalHospitalario && !this.puedeCancelarsePorPaciente(fechaCancelacion)) {
      throw new Error('La cita solo puede ser cancelada por el paciente con al menos 24 horas de anticipación.');
    }

    if (!motivo || motivo.trim().length < 5) {
      throw new Error('El motivo de cancelación debe tener al menos 5 caracteres.');
    }

    this.props.estado = esPersonalHospitalario ? 'CANCELADA_HOSPITAL' : 'CANCELADA';
    this.props.motivoCancelacion = motivo.trim();
    this.props.canceladoEn = fechaCancelacion;
    this.props.canceladoPorUsuarioId = canceladoPorUsuarioId;
    this.props.actualizadoEn = fechaCancelacion;
    this.props.version = (this.props.version ?? 1) + 1;
  }

  public toJSON(): CitaProps {
    return { ...this.props };
  }
}
