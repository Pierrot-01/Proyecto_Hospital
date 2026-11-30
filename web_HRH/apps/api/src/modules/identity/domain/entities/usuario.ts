import type { TipoDocumento } from '../value-objects/documento-identidad';

export type EstadoUsuario = 'ACTIVO' | 'INACTIVO' | 'BLOQUEADO';

export interface UsuarioProps {
  id: string;
  tipoDocumento: TipoDocumento;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  email: string | null;
  telefono: string | null;
  passwordHash: string;
  estado: EstadoUsuario;
  intentosFallidos: number;
  ultimoFalloEn: Date | null;
  bloqueadoHasta: Date | null;
  passwordCambiadoEn: Date | null;
  ultimoAccesoEn: Date | null;
  creadoEn: Date;
  actualizadoEn: Date;
  version: number;
}

export class Usuario {
  constructor(private readonly props: UsuarioProps) {}

  static crear(input: {
    id: string;
    tipoDocumento: TipoDocumento;
    numeroDocumento: string;
    nombres: string;
    apellidos: string;
    email: string | null;
    telefono: string | null;
    passwordHash: string;
    ahora: Date;
  }): Usuario {
    return new Usuario({
      id: input.id,
      tipoDocumento: input.tipoDocumento,
      numeroDocumento: input.numeroDocumento,
      nombres: input.nombres,
      apellidos: input.apellidos,
      email: input.email,
      telefono: input.telefono,
      passwordHash: input.passwordHash,
      estado: 'INACTIVO',
      intentosFallidos: 0,
      ultimoFalloEn: null,
      bloqueadoHasta: null,
      passwordCambiadoEn: null,
      ultimoAccesoEn: null,
      creadoEn: input.ahora,
      actualizadoEn: input.ahora,
      version: 1,
    });
  }

  get id(): string {
    return this.props.id;
  }
  get tipoDocumento(): TipoDocumento {
    return this.props.tipoDocumento;
  }
  get numeroDocumento(): string {
    return this.props.numeroDocumento;
  }
  get nombres(): string {
    return this.props.nombres;
  }
  get apellidos(): string {
    return this.props.apellidos;
  }
  get email(): string | null {
    return this.props.email;
  }
  get telefono(): string | null {
    return this.props.telefono;
  }
  get passwordHash(): string {
    return this.props.passwordHash;
  }
  get estado(): EstadoUsuario {
    return this.props.estado;
  }
  get intentosFallidos(): number {
    return this.props.intentosFallidos;
  }
  get ultimoFalloEn(): Date | null {
    return this.props.ultimoFalloEn;
  }
  get bloqueadoHasta(): Date | null {
    return this.props.bloqueadoHasta;
  }
  get passwordCambiadoEn(): Date | null {
    return this.props.passwordCambiadoEn;
  }
  get ultimoAccesoEn(): Date | null {
    return this.props.ultimoAccesoEn;
  }
  get creadoEn(): Date {
    return this.props.creadoEn;
  }
  get actualizadoEn(): Date {
    return this.props.actualizadoEn;
  }
  get version(): number {
    return this.props.version;
  }

  estaActivo(): boolean {
    return this.props.estado === 'ACTIVO';
  }

  estaBloqueado(ahora: Date): boolean {
    if (this.props.estado !== 'BLOQUEADO') return false;
    return this.props.bloqueadoHasta === null || this.props.bloqueadoHasta.getTime() > ahora.getTime();
  }

  /**
   * Un bloqueo con fecha de fin ya pasada: el bloqueo temporal por intentos fallidos
   * venció. El bloqueo manual de un administrador usa una fecha lejana (2099), así que
   * no entra aquí hasta esa fecha.
   */
  private tieneBloqueoVencido(ahora: Date): boolean {
    return this.props.estado === 'BLOQUEADO' && !this.estaBloqueado(ahora);
  }

  /** Activa, o con un bloqueo temporal ya vencido que se libera al autenticarse. */
  estaHabilitado(ahora: Date): boolean {
    return this.estaActivo() || this.tieneBloqueoVencido(ahora);
  }

  puedeAutenticarse(ahora: Date): boolean {
    return this.estaHabilitado(ahora) && !this.estaBloqueado(ahora);
  }

  conIntentoFallido(ahora: Date, maxIntentos: number, duracionBloqueoMinutos: number): Usuario {
    if (this.tieneBloqueoVencido(ahora)) {
      // El bloqueo anterior ya se cumplió: la cuenta vuelve a ACTIVO y el conteo empieza de cero.
      return this.conBloqueoLiberado(ahora).conIntentoFallido(
        ahora,
        maxIntentos,
        duracionBloqueoMinutos,
      );
    }
    const intentos = this.props.intentosFallidos + 1;
    const debeBloquear = intentos >= maxIntentos;
    return new Usuario({
      ...this.props,
      intentosFallidos: intentos,
      ultimoFalloEn: ahora,
      estado: debeBloquear ? 'BLOQUEADO' : this.props.estado,
      bloqueadoHasta: debeBloquear
        ? new Date(ahora.getTime() + duracionBloqueoMinutos * 60 * 1000)
        : this.props.bloqueadoHasta,
      actualizadoEn: ahora,
      version: this.props.version + 1,
    });
  }

  conAccesoExitoso(ahora: Date): Usuario {
    return new Usuario({
      ...this.props,
      intentosFallidos: 0,
      ultimoFalloEn: null,
      estado: this.props.estado === 'BLOQUEADO' ? 'ACTIVO' : this.props.estado,
      bloqueadoHasta: null,
      ultimoAccesoEn: ahora,
      actualizadoEn: ahora,
      version: this.props.version + 1,
    });
  }

  private conBloqueoLiberado(ahora: Date): Usuario {
    return new Usuario({
      ...this.props,
      estado: 'ACTIVO',
      intentosFallidos: 0,
      ultimoFalloEn: null,
      bloqueadoHasta: null,
      actualizadoEn: ahora,
      version: this.props.version,
    });
  }

  reiniciarIntentos(ahora: Date): Usuario {
    return new Usuario({
      ...this.props,
      intentosFallidos: 0,
      ultimoFalloEn: null,
      actualizadoEn: ahora,
      version: this.props.version + 1,
    });
  }

  conPassword(hash: string, ahora: Date): Usuario {
    return new Usuario({
      ...this.props,
      passwordHash: hash,
      passwordCambiadoEn: ahora,
      actualizadoEn: ahora,
      version: this.props.version + 1,
    });
  }

  conEstado(estado: EstadoUsuario, ahora: Date): Usuario {
    const bloqueadoHasta =
      estado === 'BLOQUEADO'
        ? this.props.bloqueadoHasta && this.props.bloqueadoHasta.getTime() > ahora.getTime()
          ? this.props.bloqueadoHasta
          : new Date('2099-12-31T23:59:59.000Z')
        : null;

    return new Usuario({
      ...this.props,
      estado,
      intentosFallidos: estado === 'ACTIVO' ? 0 : this.props.intentosFallidos,
      ultimoFalloEn: estado === 'ACTIVO' ? null : this.props.ultimoFalloEn,
      bloqueadoHasta,
      actualizadoEn: ahora,
      version: this.props.version + 1,
    });
  }

  conDatosActualizados(input: {
    nombres?: string;
    apellidos?: string;
    email?: string | null;
    telefono?: string | null;
    estado?: EstadoUsuario;
    ahora: Date;
  }): Usuario {
    const nuevoEstado = input.estado ?? this.props.estado;
    const cambiaEstado = nuevoEstado !== this.props.estado;
    const bloqueadoHasta = cambiaEstado
      ? nuevoEstado === 'BLOQUEADO'
        ? this.props.bloqueadoHasta && this.props.bloqueadoHasta.getTime() > input.ahora.getTime()
          ? this.props.bloqueadoHasta
          : new Date('2099-12-31T23:59:59.000Z')
        : null
      : this.props.bloqueadoHasta;

    return new Usuario({
      ...this.props,
      nombres: input.nombres ?? this.props.nombres,
      apellidos: input.apellidos ?? this.props.apellidos,
      email: input.email !== undefined ? input.email : this.props.email,
      telefono: input.telefono !== undefined ? input.telefono : this.props.telefono,
      estado: nuevoEstado,
      intentosFallidos:
        cambiaEstado && nuevoEstado === 'ACTIVO' ? 0 : this.props.intentosFallidos,
      ultimoFalloEn: cambiaEstado && nuevoEstado === 'ACTIVO' ? null : this.props.ultimoFalloEn,
      bloqueadoHasta,
      actualizadoEn: input.ahora,
      version: this.props.version + 1,
    });
  }
}
