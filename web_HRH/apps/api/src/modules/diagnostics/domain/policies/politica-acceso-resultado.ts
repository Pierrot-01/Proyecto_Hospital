import type { ResultadoDiagnostico } from '../entities/resultado-diagnostico';

export interface PoliticaAccesoResultadoParams {
  resultado: ResultadoDiagnostico;
  actorUserId: string;
  actorRoles: string[];
  patientUserId: string | null;
  esRepresentanteActivoConAlcance: boolean;
}

export class PoliticaAccesoResultado {
  public static esClinicoAutorizado(
    roles: string[],
    tipoServicio: 'LABORATORIO' | 'IMAGENES',
  ): boolean {
    if (
      roles.includes('ADMINISTRADOR') ||
      roles.includes('AGENTE_ADMISION') ||
      roles.includes('AUDITOR')
    ) {
      return false;
    }

    if (roles.includes('VALIDADOR') || roles.includes('MEDICO')) {
      return true;
    }

    if (tipoServicio === 'LABORATORIO' && roles.includes('LABORATORIO')) {
      return true;
    }

    if (tipoServicio === 'IMAGENES' && roles.includes('IMAGENES')) {
      return true;
    }

    return false;
  }

  public static puedeVer(params: PoliticaAccesoResultadoParams): boolean {
    if (this.esClinicoAutorizado(params.actorRoles, params.resultado.tipoServicio)) {
      return true;
    }

    // Titularidad: solo si el paciente tiene cuenta y coincide el userId
    const esTitular = params.patientUserId !== null && params.actorUserId === params.patientUserId;
    const esRepresentanteValido =
      params.actorRoles.includes('REPRESENTANTE') && params.esRepresentanteActivoConAlcance;

    if (esTitular || esRepresentanteValido) {
      // Paciente y representante solo pueden ver resultados formalmente validados
      return params.resultado.puedeDescargarsePorPaciente();
    }

    return false;
  }

  public static puedeDescargar(params: PoliticaAccesoResultadoParams): {
    permitido: boolean;
    razon?: string;
  } {
    const esClinico = this.esClinicoAutorizado(
      params.actorRoles,
      params.resultado.tipoServicio,
    );

    if (esClinico) {
      return { permitido: true };
    }

    const esTitular = params.patientUserId !== null && params.actorUserId === params.patientUserId;
    const esRepresentanteValido =
      params.actorRoles.includes('REPRESENTANTE') && params.esRepresentanteActivoConAlcance;

    if (!esTitular && !esRepresentanteValido) {
      return {
        permitido: false,
        razon:
          'No tiene autorización ni vínculo legal vigente para acceder a los datos clínicos del paciente.',
      };
    }

    if (!params.resultado.puedeDescargarsePorPaciente()) {
      return {
        permitido: false,
        razon:
          'El informe clínico aún se encuentra en proceso de validación facultativa médica y no puede ser descargado.',
      };
    }

    return { permitido: true };
  }
}
