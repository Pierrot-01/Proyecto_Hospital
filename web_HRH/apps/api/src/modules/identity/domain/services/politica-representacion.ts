export interface SolicitudRepresentacion {
  pacienteUsuarioId: string | null;
  representanteUsuarioId: string;
  solicitanteUsuarioId: string;
  solicitanteEsRepresentante: boolean;
  solicitanteEsPacienteOResponsable: boolean;
  solicitanteEsAgenteAdmision: boolean;
}

export class PoliticaRepresentacion {
  validarSolicitud(input: SolicitudRepresentacion): void {
    if (input.solicitanteUsuarioId === input.representanteUsuarioId) {
      throw new Error('Un usuario no puede representarse a sí mismo.');
    }
    if (input.pacienteUsuarioId && input.pacienteUsuarioId === input.representanteUsuarioId) {
      throw new Error('El representante no puede ser el propio paciente.');
    }
    if (input.solicitanteEsRepresentante) {
      throw new Error('Un representante no puede delegar la representación en un tercero.');
    }
    if (
      !input.solicitanteEsPacienteOResponsable &&
      !input.solicitanteEsAgenteAdmision
    ) {
      throw new Error('El solicitante no está autorizado para solicitar una representación.');
    }
  }

  validarAprobacion(input: { agenteUsuarioId: string; representanteUsuarioId: string }): void {
    if (input.agenteUsuarioId === input.representanteUsuarioId) {
      throw new Error('El agente de admisión no puede aprobar su propia representación.');
    }
  }

  validarVigencia(iniciaEn: Date, finalizaEn: Date): void {
    if (finalizaEn.getTime() <= iniciaEn.getTime()) {
      throw new Error('La fecha de fin debe ser posterior a la de inicio.');
    }
  }
}
