import type { PoliticaSesion } from '../value-objects/politica-sesion';

export type EstadoSesion = 'ACTIVA' | 'CERRADA' | 'EXPIRADA' | 'REVOCADA';

export interface SesionProps {
  id: string;
  usuarioId: string;
  refreshTokenHash: string;
  csrfSecretHash: string;
  ipOrigen: string;
  userAgent: string | null;
  estado: EstadoSesion;
  creadaEn: Date;
  ultimoUsoEn: Date;
  expiraAbsolutaEn: Date;
  revocadaEn: Date | null;
  motivoRevocacion: string | null;
}

export class Sesion {
  constructor(private readonly props: SesionProps) {}

  get id(): string {
    return this.props.id;
  }
  get usuarioId(): string {
    return this.props.usuarioId;
  }
  get refreshTokenHash(): string {
    return this.props.refreshTokenHash;
  }
  get csrfSecretHash(): string {
    return this.props.csrfSecretHash;
  }
  get ipOrigen(): string {
    return this.props.ipOrigen;
  }
  get userAgent(): string | null {
    return this.props.userAgent;
  }
  get estado(): EstadoSesion {
    return this.props.estado;
  }
  get creadaEn(): Date {
    return this.props.creadaEn;
  }
  get ultimoUsoEn(): Date {
    return this.props.ultimoUsoEn;
  }
  get expiraAbsolutaEn(): Date {
    return this.props.expiraAbsolutaEn;
  }
  get revocadaEn(): Date | null {
    return this.props.revocadaEn;
  }
  get motivoRevocacion(): string | null {
    return this.props.motivoRevocacion;
  }

  estaActiva(): boolean {
    return this.props.estado === 'ACTIVA';
  }

  estaVigente(ahora: Date, politica: PoliticaSesion): boolean {
    return (
      this.estaActiva() &&
      !politica.estaExpirada(this.props.creadaEn, this.props.ultimoUsoEn, ahora)
    );
  }

  revocar(motivo: string, ahora: Date): Sesion {
    return new Sesion({
      ...this.props,
      estado: 'REVOCADA',
      revocadaEn: ahora,
      motivoRevocacion: motivo,
    });
  }

  cerrar(ahora: Date): Sesion {
    return new Sesion({
      ...this.props,
      estado: 'CERRADA',
      revocadaEn: ahora,
      motivoRevocacion: 'LOGOUT',
    });
  }

  expirar(ahora: Date): Sesion {
    return new Sesion({
      ...this.props,
      estado: 'EXPIRADA',
      revocadaEn: ahora,
      motivoRevocacion: 'EXPIRACION',
    });
  }
}
