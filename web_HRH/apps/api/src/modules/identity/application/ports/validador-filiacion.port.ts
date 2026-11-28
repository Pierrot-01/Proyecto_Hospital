export type EstadoVerificacionFiliacion =
  | 'CONFIRMADA'
  | 'IDENTIDAD_SIN_FILIACION'
  | 'NO_CONCLUYENTE'
  | 'SERVICIO_NO_DISPONIBLE';

export interface ResultadoFiliacion {
  filiacionAcreditada: boolean;
  esSimulacion: boolean;
  estado: EstadoVerificacionFiliacion;
  fuente: string;
  referencia: string | null;
  detalle?: string | null;
}

export interface ValidadorFiliacionPort {
  verificarFiliacion(
    representanteUsuarioId: string,
    pacienteId: string,
  ): Promise<ResultadoFiliacion>;
}
