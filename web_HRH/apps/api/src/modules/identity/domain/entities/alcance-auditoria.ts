export type TipoAlcanceAuditoria = 'MODULE' | 'PATIENT';

export interface AlcanceAuditoriaProps {
  id: string;
  auditorUsuarioId: string;
  tipoAlcance: TipoAlcanceAuditoria;
  referencia: string;
  otorgadoPor: string | null;
  otorgadoEn: Date;
  revocadoEn: Date | null;
}

export class AlcanceAuditoria {
  constructor(private readonly props: AlcanceAuditoriaProps) {}

  get id(): string {
    return this.props.id;
  }
  get auditorUsuarioId(): string {
    return this.props.auditorUsuarioId;
  }
  get tipoAlcance(): TipoAlcanceAuditoria {
    return this.props.tipoAlcance;
  }
  get referencia(): string {
    return this.props.referencia;
  }
  get otorgadoPor(): string | null {
    return this.props.otorgadoPor;
  }
  get otorgadoEn(): Date {
    return this.props.otorgadoEn;
  }
  get revocadoEn(): Date | null {
    return this.props.revocadoEn;
  }

  estaActivo(): boolean {
    return this.props.revocadoEn === null;
  }
}
