/**
 * Spec 008 · Persistencia del registro de pacientes y la verificación de identidad.
 * Las cuentas sin fila de registro se consideran verificadas (N2).
 */
export type NivelAcceso = 'N1' | 'N2';
export type OrigenRegistro = 'VENTANILLA' | 'WEB';
export type EstadoVerificacion = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';

export interface DatosRegistro {
  userId: string;
  nivel: NivelAcceso;
  origen: OrigenRegistro;
  debeCambiarPassword: boolean;
  claveTemporalVenceEn: Date | null;
}

export interface SolicitudVerificacion {
  id: string;
  userId: string;
  estado: EstadoVerificacion;
  claveAnverso: string;
  claveReverso: string;
  claveSelfie: string;
  motivoRechazo: string | null;
  revisadoPor: string | null;
  revisadoEn: Date | null;
  creadoEn: Date;
}

export interface SolicitudPendienteConTitular extends SolicitudVerificacion {
  documentType: string;
  documentNumber: string;
  nombreCompleto: string;
}

export interface FichaPaciente {
  id: string;
  userId: string | null;
}

export interface RegistroRepository {
  findRegistro(userId: string): Promise<DatosRegistro | null>;
  guardarRegistro(datos: {
    userId: string;
    nivel: NivelAcceso;
    origen: OrigenRegistro;
    debeCambiarPassword: boolean;
    claveTemporalVenceEn: Date | null;
    registradoPor: string | null;
    verificadoPor: string | null;
    ahora: Date;
  }): Promise<void>;
  elevarANivel2(userId: string, verificadoPor: string, ahora: Date): Promise<void>;
  marcarPasswordCambiada(userId: string, ahora: Date): Promise<void>;

  findFichaPorDocumento(tipo: string, numero: string): Promise<FichaPaciente | null>;
  crearFicha(datos: {
    id: string;
    userId: string;
    tipo: string;
    numero: string;
    nombres: string;
    apellidos: string;
    fechaNacimiento: string;
  }): Promise<void>;
  vincularFicha(patientId: string, userId: string): Promise<void>;

  crearSolicitud(datos: {
    id: string;
    userId: string;
    claveAnverso: string;
    claveReverso: string;
    claveSelfie: string;
    ahora: Date;
  }): Promise<void>;
  findSolicitudPendiente(userId: string): Promise<SolicitudVerificacion | null>;
  findUltimaSolicitud(userId: string): Promise<SolicitudVerificacion | null>;
  findSolicitudParaActualizar(id: string): Promise<SolicitudVerificacion | null>;
  findSolicitud(id: string): Promise<SolicitudVerificacion | null>;
  listarPendientes(): Promise<SolicitudPendienteConTitular[]>;
  resolverSolicitud(datos: {
    id: string;
    estado: 'APROBADA' | 'RECHAZADA';
    revisadoPor: string;
    motivo: string | null;
    ahora: Date;
  }): Promise<void>;
}
