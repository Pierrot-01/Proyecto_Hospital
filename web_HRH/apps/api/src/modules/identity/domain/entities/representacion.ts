export type EstadoRepresentacion = 'PENDIENTE' | 'ACTIVA' | 'RECHAZADA' | 'REVOCADA' | 'VENCIDA';

export type AlcanceRepresentacion = 'CITAS' | 'RESULTADOS' | 'DATOS_PERSONALES';

export interface RepresentacionProps {
  id: string;
  pacienteId: string;
  representanteUsuarioId: string;
  estado: EstadoRepresentacion;
  alcances: AlcanceRepresentacion[];
  iniciaEn: Date | null;
  finalizaEn: Date | null;
  solicitadoPor: string | null;
  referenciaVerificacion?: string | null;
  origenVerificacion?: string | null;
  otorgadoPor: string | null;
  rechazadoPor?: string | null;
  rechazadaEn?: Date | null;
  revocadoPor: string | null;
  revocadaEn: Date | null;
  motivoRechazo: string | null;
  creadaEn: Date;
  actualizadaEn: Date;
}

const TRANSICIONES: Record<EstadoRepresentacion, EstadoRepresentacion[]> = {
  PENDIENTE: ['ACTIVA', 'RECHAZADA'],
  ACTIVA: ['REVOCADA', 'VENCIDA'],
  RECHAZADA: [],
  REVOCADA: [],
  VENCIDA: [],
};

export class Representacion {
  constructor(private readonly props: RepresentacionProps) {}

  get id(): string {
    return this.props.id;
  }
  get pacienteId(): string {
    return this.props.pacienteId;
  }
  get representanteUsuarioId(): string {
    return this.props.representanteUsuarioId;
  }
  get estado(): EstadoRepresentacion {
    return this.props.estado;
  }
  get alcances(): AlcanceRepresentacion[] {
    return [...this.props.alcances];
  }
  get iniciaEn(): Date | null {
    return this.props.iniciaEn;
  }
  get finalizaEn(): Date | null {
    return this.props.finalizaEn;
  }
  get motivoRechazo(): string | null {
    return this.props.motivoRechazo;
  }
  get solicitadoPor(): string | null {
    return this.props.solicitadoPor;
  }
  get referenciaVerificacion(): string | null {
    return this.props.referenciaVerificacion ?? null;
  }
  get origenVerificacion(): string | null {
    return this.props.origenVerificacion ?? null;
  }
  get otorgadoPor(): string | null {
    return this.props.otorgadoPor;
  }
  get rechazadoPor(): string | null {
    return this.props.rechazadoPor ?? null;
  }
  get rechazadaEn(): Date | null {
    return this.props.rechazadaEn ?? null;
  }
  get revocadoPor(): string | null {
    return this.props.revocadoPor;
  }
  get revocadaEn(): Date | null {
    return this.props.revocadaEn;
  }
  get creadaEn(): Date {
    return this.props.creadaEn;
  }
  get actualizadaEn(): Date {
    return this.props.actualizadaEn;
  }

  esTerminal(): boolean {
    return ['RECHAZADA', 'REVOCADA', 'VENCIDA'].includes(this.props.estado);
  }

  estaVigente(ahora: Date): boolean {
    if (this.props.estado !== 'ACTIVA') return false;
    const inicio = this.props.iniciaEn?.getTime();
    const fin = this.props.finalizaEn?.getTime();
    const instante = ahora.getTime();
    return (
      inicio !== undefined &&
      fin !== undefined &&
      Number.isFinite(inicio) &&
      Number.isFinite(fin) &&
      Number.isFinite(instante) &&
      inicio < fin &&
      inicio <= instante &&
      instante < fin
    );
  }

  cubreAlcance(alcance: AlcanceRepresentacion): boolean {
    return this.props.alcances.includes(alcance);
  }

  private transicionar(estado: EstadoRepresentacion, ahora: Date): Representacion {
    if (!TRANSICIONES[this.props.estado].includes(estado)) {
      throw new Error(`Transición inválida de ${this.props.estado} a ${estado}.`);
    }
    return new Representacion({ ...this.props, estado, actualizadaEn: ahora });
  }

  aprobar(input: {
    iniciaEn: Date;
    finalizaEn: Date;
    otorgadoPor: string;
    referenciaVerificacion: string;
    origenVerificacion?: string | null;
    ahora: Date;
  }): Representacion {
    if (
      !Number.isFinite(input.iniciaEn.getTime()) ||
      !Number.isFinite(input.finalizaEn.getTime()) ||
      input.finalizaEn.getTime() <= input.iniciaEn.getTime()
    ) {
      throw new Error('La fecha de fin debe ser posterior a la de inicio.');
    }
    const refLimpia = input.referenciaVerificacion?.trim() ?? '';
    if (refLimpia.length === 0) {
      throw new Error(
        'Se requiere una referencia documental o constancia válida para aprobar la representación.',
      );
    }
    const aprobada = this.transicionar('ACTIVA', input.ahora);
    return new Representacion({
      ...aprobada.props,
      iniciaEn: input.iniciaEn,
      finalizaEn: input.finalizaEn,
      otorgadoPor: input.otorgadoPor,
      referenciaVerificacion: refLimpia,
      origenVerificacion: input.origenVerificacion ?? 'ADMISION_PRESENCIAL',
    });
  }

  rechazar(motivo: string, ahora: Date, rechazadoPor?: string | null): Representacion {
    if (motivo.trim().length < 10) {
      throw new Error('El motivo de rechazo debe tener al menos 10 caracteres.');
    }
    const rechazada = this.transicionar('RECHAZADA', ahora);
    return new Representacion({
      ...rechazada.props,
      motivoRechazo: motivo.trim(),
      rechazadoPor: rechazadoPor ?? null,
      rechazadaEn: ahora,
    });
  }

  revocar(revocadoPor: string, ahora: Date): Representacion {
    const revocada = this.transicionar('REVOCADA', ahora);
    return new Representacion({
      ...revocada.props,
      revocadoPor,
      revocadaEn: ahora,
    });
  }

  vencer(ahora: Date): Representacion {
    return this.transicionar('VENCIDA', ahora);
  }
}
