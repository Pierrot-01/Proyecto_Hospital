/**
 * Validación de identidad del documento (RENIEC en producción real).
 * En el proyecto académico se usa un adaptador simulado (spec 001 y 008).
 */
export interface DatosDocumentoAValidar {
  tipoDocumento: string;
  numeroDocumento: string;
  fechaEmision: string; // AAAA-MM-DD
  fechaNacimiento: string; // AAAA-MM-DD
}

export interface ValidadorIdentidadPort {
  verificar(datos: DatosDocumentoAValidar): Promise<boolean>;
}
