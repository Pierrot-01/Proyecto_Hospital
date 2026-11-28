import { Inject, Injectable } from '@nestjs/common';
import type { AlcanceRepresentacion } from '../../domain/entities/representacion';
import { tienePermiso } from '../../domain/services/matriz-permisos';
import { PoliticaAccesoPaciente } from '../../domain/services/politica-acceso-paciente';
import type { RepresentacionRepository } from '../ports/representacion.repository';
import { REPRESENTACION_REPOSITORY } from '../ports/tokens';

export interface AutorizarAccesoInput {
  usuarioId: string;
  roles: readonly string[];
  permisoRequerido?: string;
  recursoPacienteId?: string;
  alcanceRepresentacion?: AlcanceRepresentacion;
}

export interface AutorizarAccesoResultado {
  autorizado: boolean;
  motivo?: string | undefined;
  tipoAcceso?: 'GLOBAL' | 'TITULAR' | 'REPRESENTANTE' | undefined;
}

/**
 * Caso de uso central para verificar la autorización de un usuario
 * tanto a nivel de permisos RBAC como por titularidad/representación del paciente.
 */
@Injectable()
export class AutorizarAccesoUseCase {
  private readonly politicaPaciente = new PoliticaAccesoPaciente();

  constructor(
    @Inject(REPRESENTACION_REPOSITORY)
    private readonly representaciones: RepresentacionRepository,
  ) {}

  async ejecutar(input: AutorizarAccesoInput): Promise<AutorizarAccesoResultado> {
    const { usuarioId, roles, permisoRequerido, recursoPacienteId, alcanceRepresentacion } =
      input;

    // 1. Verificación de permiso RBAC si se especificó
    if (permisoRequerido && !tienePermiso(roles, permisoRequerido)) {
      return {
        autorizado: false,
        motivo: `El usuario no cuenta con el permiso requerido: ${permisoRequerido}`,
      };
    }

    // 2. Verificación de titularidad si se especificó un paciente objetivo
    if (recursoPacienteId) {
      const representacionesActivas = [];
      if (usuarioId !== recursoPacienteId) {
        const activa = await this.representaciones.findActive(recursoPacienteId, usuarioId);
        if (activa) {
          representacionesActivas.push(activa);
        }
      }

      const evalPaciente = this.politicaPaciente.evaluar({
        actorUsuarioId: usuarioId,
        pacienteId: recursoPacienteId,
        alcanceRequerido: alcanceRepresentacion ?? 'DATOS_PERSONALES',
        representacionesActivas,
      });

      if (!evalPaciente.permitido) {
        return {
          autorizado: false,
          motivo:
            evalPaciente.motivo ??
            'Acceso denegado: el usuario no es el titular del recurso ni cuenta con representación vigente.',
        };
      }

      return {
        autorizado: true,
        tipoAcceso: evalPaciente.tipoAcceso,
      };
    }

    return {
      autorizado: true,
      tipoAcceso: 'GLOBAL',
    };
  }
}
