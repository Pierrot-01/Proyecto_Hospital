import {
  ESPECIALIDAD_INFORMANTE_POR_SERVICIO,
  serviciosQueInforma,
  type DiagnosticServiceType,
} from '@hhrh/contracts';

const NOMBRE_ESPECIALIDAD: Record<DiagnosticServiceType, string> = {
  IMAGENES: 'Radiología',
  LABORATORIO: 'Patología Clínica',
};

const NOMBRE_SERVICIO: Record<DiagnosticServiceType, string> = {
  IMAGENES: 'estudios de imágenes',
  LABORATORIO: 'resultados de laboratorio',
};

/**
 * Quién puede informar (aprobar o devolver) un estudio diagnóstico.
 *
 * Ver un resultado y firmarlo son cosas distintas: el médico tratante puede ver los
 * resultados de su paciente (PoliticaAccesoResultado), pero el informe oficial lo firma
 * solo el especialista del servicio: el radiólogo las imágenes y el patólogo clínico el
 * laboratorio.
 */
export class PoliticaInformeDiagnostico {
  static serviciosPermitidos(codigoEspecialidad: string | null | undefined): DiagnosticServiceType[] {
    return serviciosQueInforma(codigoEspecialidad);
  }

  static puedeInformar(
    codigoEspecialidad: string | null | undefined,
    servicio: DiagnosticServiceType,
  ): boolean {
    return (
      codigoEspecialidad !== null &&
      codigoEspecialidad !== undefined &&
      ESPECIALIDAD_INFORMANTE_POR_SERVICIO[servicio] === codigoEspecialidad
    );
  }

  /** Mensaje para el médico cuando intenta informar un estudio de otro servicio. */
  static motivoRechazo(servicio: DiagnosticServiceType): string {
    return `Solo un médico de ${NOMBRE_ESPECIALIDAD[servicio]} puede informar ${NOMBRE_SERVICIO[servicio]}.`;
  }
}
