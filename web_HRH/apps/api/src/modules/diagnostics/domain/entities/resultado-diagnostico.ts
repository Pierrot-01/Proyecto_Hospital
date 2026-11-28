import { createHmac } from 'node:crypto';

export type TipoServicioDiagnostico = 'LABORATORIO' | 'IMAGENES';
export type EstadoResultadoDiagnostico = 'PENDIENTE_VALIDACION' | 'VALIDADO' | 'RECHAZADO';

export interface ArchivoInformeProps {
  claveMinio: string;
  nombreArchivo: string;
  mimeType: string;
  tamanioBytes: number;
  hashSha256: string;
}

export interface ResultadoDiagnosticoProps {
  id: string;
  pacienteId: string;
  tipoServicio: TipoServicioDiagnostico;
  areaOModalidad: string;
  codigoExamen: string;
  nombreExamen: string;
  estado: EstadoResultadoDiagnostico;
  usuarioCargaId: string;
  archivoInforme: ArchivoInformeProps;
  medicoValidadorId?: string | null;
  validadoEn?: Date | null;
  firmaHmac?: string | null;
  qrPayload?: string | null;
  motivoRechazo?: string | null;
  version?: number;
  creadoEn?: Date;
  actualizadoEn?: Date;
}

export class ResultadoDiagnostico {
  private props: ResultadoDiagnosticoProps;

  constructor(props: ResultadoDiagnosticoProps) {
    if (!props.pacienteId || !props.codigoExamen || !props.nombreExamen) {
      throw new Error('Propiedades obligatorias del resultado diagnóstico faltantes.');
    }
    if (!props.archivoInforme?.hashSha256) {
      throw new Error('El hash criptográfico SHA-256 del informe es obligatorio.');
    }

    this.props = {
      ...props,
      version: props.version ?? 1,
      creadoEn: props.creadoEn ?? new Date(),
      actualizadoEn: props.actualizadoEn ?? new Date(),
    };
  }

  get id(): string {
    return this.props.id;
  }

  get pacienteId(): string {
    return this.props.pacienteId;
  }

  get tipoServicio(): TipoServicioDiagnostico {
    return this.props.tipoServicio;
  }

  get areaOModalidad(): string {
    return this.props.areaOModalidad;
  }

  get codigoExamen(): string {
    return this.props.codigoExamen;
  }

  get nombreExamen(): string {
    return this.props.nombreExamen;
  }

  get estado(): EstadoResultadoDiagnostico {
    return this.props.estado;
  }

  get usuarioCargaId(): string {
    return this.props.usuarioCargaId;
  }

  get archivoInforme(): ArchivoInformeProps {
    return { ...this.props.archivoInforme };
  }

  get medicoValidadorId(): string | null | undefined {
    return this.props.medicoValidadorId;
  }

  get validadoEn(): Date | null | undefined {
    return this.props.validadoEn;
  }

  get firmaHmac(): string | null | undefined {
    return this.props.firmaHmac;
  }

  get qrPayload(): string | null | undefined {
    return this.props.qrPayload;
  }

  get motivoRechazo(): string | null | undefined {
    return this.props.motivoRechazo;
  }

  get version(): number {
    return this.props.version ?? 1;
  }

  get creadoEn(): Date {
    return this.props.creadoEn ?? new Date();
  }

  get actualizadoEn(): Date {
    return this.props.actualizadoEn ?? new Date();
  }

  public puedeDescargarsePorPaciente(): boolean {
    return this.props.estado === 'VALIDADO';
  }

  public validar(
    doctorId: string,
    cmpNumber: string,
    secretKey: string,
  ): void {
    if (this.props.estado === 'VALIDADO') {
      throw new Error('El estudio ya se encuentra validado y sellado criptográficamente.');
    }

    if (!doctorId || doctorId.trim() === '') {
      throw new Error('El identificador del médico validador es obligatorio.');
    }

    if (!cmpNumber || cmpNumber.trim() === '' || cmpNumber === 'CMP-UNKNOWN') {
      throw new Error('El número de colegiatura médica (CMP) es obligatorio para firmar el estudio.');
    }

    if (!secretKey || secretKey.length < 32) {
      throw new Error('La clave secreta para la firma HMAC debe tener al menos 32 caracteres.');
    }

    const ahora = new Date();
    const datosAFirmar = `${this.props.id}|${cmpNumber.toUpperCase()}|${this.props.archivoInforme.hashSha256}|${ahora.toISOString()}`;
    const firma = createHmac('sha256', secretKey).update(datosAFirmar).digest('hex');
    const qr = `HHRH|DOC|${this.props.id}|${cmpNumber.toUpperCase()}|${this.props.archivoInforme.hashSha256}`;

    this.props.estado = 'VALIDADO';
    this.props.medicoValidadorId = doctorId;
    this.props.validadoEn = ahora;
    this.props.firmaHmac = firma;
    this.props.qrPayload = qr;
    this.props.motivoRechazo = null;
    this.props.actualizadoEn = ahora;
    this.props.version = (this.props.version ?? 1) + 1;
  }

  public verificarIntegridad(secretKey: string, cmpNumber?: string): boolean {
    if (
      this.props.estado !== 'VALIDADO' ||
      !this.props.firmaHmac ||
      !this.props.validadoEn ||
      !this.props.qrPayload
    ) {
      return false;
    }

    const cmp = cmpNumber ?? this.props.qrPayload.split('|')[3];
    if (!cmp) {
      return false;
    }

    const datosAFirmar = `${this.props.id}|${cmp.toUpperCase()}|${this.props.archivoInforme.hashSha256}|${this.props.validadoEn.toISOString()}`;
    const firmaEsperada = createHmac('sha256', secretKey).update(datosAFirmar).digest('hex');
    return this.props.firmaHmac === firmaEsperada;
  }

  public rechazar(motivo: string, doctorId: string): void {
    if (this.props.estado === 'VALIDADO') {
      throw new Error('No se puede rechazar un estudio que ya fue previamente validado y publicado.');
    }

    if (!motivo || motivo.trim().length < 10) {
      throw new Error('El motivo de observación técnica debe tener al menos 10 caracteres.');
    }

    const ahora = new Date();
    this.props.estado = 'RECHAZADO';
    this.props.medicoValidadorId = doctorId;
    this.props.validadoEn = ahora;
    this.props.motivoRechazo = motivo.trim();
    this.props.actualizadoEn = ahora;
    this.props.version = (this.props.version ?? 1) + 1;
  }

  public rectificarInforme(
    nuevoArchivo: ArchivoInformeProps,
    actorUserId: string,
  ): {
    claveMinioAnterior: string;
    hashAnterior: string;
    estadoAnterior: EstadoResultadoDiagnostico;
    motivoRechazoPrevio: string | null;
  } {
    if (this.props.estado === 'VALIDADO') {
      throw new Error(
        'No se puede modificar ni reemplazar un estudio que ya fue validado y sellado criptográficamente.',
      );
    }

    if (!nuevoArchivo?.claveMinio || !nuevoArchivo?.hashSha256) {
      throw new Error('El nuevo archivo e identificador SHA-256 son obligatorios para rectificar el estudio.');
    }

    if (!actorUserId || actorUserId.trim() === '') {
      throw new Error('El usuario que realiza la rectificación es obligatorio.');
    }

    const claveMinioAnterior = this.props.archivoInforme.claveMinio;
    const hashAnterior = this.props.archivoInforme.hashSha256;
    const estadoAnterior = this.props.estado;
    const motivoRechazoPrevio = this.props.motivoRechazo ?? null;

    const ahora = new Date();
    this.props.archivoInforme = { ...nuevoArchivo };
    this.props.usuarioCargaId = actorUserId;
    this.props.estado = 'PENDIENTE_VALIDACION';
    this.props.medicoValidadorId = null;
    this.props.validadoEn = null;
    this.props.firmaHmac = null;
    this.props.qrPayload = null;
    // Conservar motivo de rechazo previo para que el médico revisor lo vea tras el reenvío (F005-UI-02).
    // Nunca se expone al paciente y se limpia únicamente al aprobar (validar()).
    this.props.motivoRechazo = motivoRechazoPrevio;
    this.props.actualizadoEn = ahora;
    this.props.version = (this.props.version ?? 1) + 1;

    return {
      claveMinioAnterior,
      hashAnterior,
      estadoAnterior,
      motivoRechazoPrevio,
    };
  }

  public toJSON(): ResultadoDiagnosticoProps {
    return { ...this.props };
  }
}
