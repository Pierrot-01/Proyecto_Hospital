import { Inject, Injectable, Logger } from '@nestjs/common';
import type { PacientePort } from '../../application/ports/paciente.port';
import type {
  ResultadoFiliacion,
  ValidadorFiliacionPort,
} from '../../application/ports/validador-filiacion.port';
import { PACIENTE_PORT } from '../../application/ports/tokens';

/**
 * Adaptador de verificación de filiación.
 *
 * IMPORTANTE (Integridad SDD — Feature 001 FR-016):
 * El proyecto no cuenta actualmente con integración, credenciales ni canal oficial hacia RENIEC
 * o Padrón Nominal. Una columna relacional interna (`patients.legal_guardian_user_id`) jamás puede
 * presentarse como consulta verificada a RENIEC ni inventar números de actas de nacimiento, ni
 * habilitar permisos reales de representación sin evidencia verificada.
 *
 * En consecuencia, este adaptador reporta de forma transparente la ausencia del verificador externo
 * y el origen real interno observado, derivando la solicitud al procedimiento alternativo aprobado:
 * revisión presencial y registro de constancia documental por `AGENTE_ADMISION`.
 */
@Injectable()
export class ValidadorFiliacionAdapter implements ValidadorFiliacionPort {
  private readonly logger = new Logger(ValidadorFiliacionAdapter.name);

  constructor(@Inject(PACIENTE_PORT) private readonly pacientes: PacientePort) {}

  async verificarFiliacion(
    representanteUsuarioId: string,
    pacienteId: string,
  ): Promise<ResultadoFiliacion> {
    const paciente = await this.pacientes.findById(pacienteId);
    if (!paciente) {
      return {
        filiacionAcreditada: false,
        esSimulacion: false,
        estado: 'NO_CONCLUYENTE',
        fuente: 'FICHA_PACIENTE_INTERNA_HHRH',
        referencia: null,
        detalle: 'No se encontró ficha clínica interna para contrastar al menor.',
      };
    }

    const coincideApoderadoInterno = paciente.legalGuardianUserId === representanteUsuarioId;
    this.logger.warn(
      `[filiacion-bloqueo-externo] Sin integración oficial de filiación configurada para paciente ${pacienteId} (coincidencia interna=${coincideApoderadoInterno}); se deriva a revisión presencial de Admisión.`,
    );

    return {
      filiacionAcreditada: false,
      esSimulacion: false,
      estado: 'SERVICIO_NO_DISPONIBLE',
      fuente: coincideApoderadoInterno
        ? 'FICHA_INTERNA_SIN_VERIFICACION_EXTERNA'
        : 'VERIFICADOR_EXTERNO_NO_INTEGRADO',
      referencia: null,
      detalle: coincideApoderadoInterno
        ? 'Existe vínculo interno previo en ficha de paciente, pero no hay verificador externo oficial conectado; requiere constancia revisada por Admisión.'
        : 'Verificador externo de filiación no integrado en este despliegue; requiere constancia revisada por Admisión.',
    };
  }
}
