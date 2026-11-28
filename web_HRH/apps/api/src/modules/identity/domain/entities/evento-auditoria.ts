export type ResultadoAuditoria = 'SUCCESS' | 'DENIED' | 'ERROR';

export type TipoRecursoAuditoria =
  | 'SESSION'
  | 'USER'
  | 'REPRESENTATION'
  | 'AUDIT'
  | 'EVIDENCE'
  | 'REPORT'
  | 'APPOINTMENT';

export interface EventoAuditoriaProps {
  id: string;
  secuencia: number;
  tipoEvento: string;
  actorUsuarioId: string | null;
  actorRoles: string[];
  accion: string;
  recursoTipo: TipoRecursoAuditoria;
  recursoId: string | null;
  resultado: ResultadoAuditoria;
  ipOrigen: string;
  userAgent: string | null;
  ocurridoEn: Date;
  metadata: Record<string, unknown>;
  prevHash: string | null;
  hash: string;
}

export class EventoAuditoria {
  constructor(private readonly props: EventoAuditoriaProps) {}

  get id(): string {
    return this.props.id;
  }
  get secuencia(): number {
    return this.props.secuencia;
  }
  get tipoEvento(): string {
    return this.props.tipoEvento;
  }
  get actorUsuarioId(): string | null {
    return this.props.actorUsuarioId;
  }
  get actorRoles(): string[] {
    return [...this.props.actorRoles];
  }
  get accion(): string {
    return this.props.accion;
  }
  get recursoTipo(): TipoRecursoAuditoria {
    return this.props.recursoTipo;
  }
  get recursoId(): string | null {
    return this.props.recursoId;
  }
  get resultado(): ResultadoAuditoria {
    return this.props.resultado;
  }
  get ipOrigen(): string {
    return this.props.ipOrigen;
  }
  get userAgent(): string | null {
    return this.props.userAgent;
  }
  get ocurridoEn(): Date {
    return this.props.ocurridoEn;
  }
  get metadata(): Record<string, unknown> {
    return { ...this.props.metadata };
  }
  get prevHash(): string | null {
    return this.props.prevHash;
  }
  get hash(): string {
    return this.props.hash;
  }

  toJSON(): EventoAuditoriaProps {
    return { ...this.props, actorRoles: [...this.props.actorRoles], metadata: { ...this.props.metadata } };
  }
}
