import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import {
  type AlcanceRepresentacion,
  type EstadoRepresentacion,
  Representacion,
} from '../../domain/entities/representacion';
import type { AuditoriaServicePort } from '../ports/auditoria.service.port';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work.port';
import type { PacientePort } from '../ports/paciente.port';
import type { Reloj } from '../ports/reloj.port';
import type { RevocationList } from '../ports/revocation-list.port';
import type { ValidadorFiliacionPort } from '../ports/validador-filiacion.port';
import {
  AUDITORIA_SERVICE,
  IDENTITY_UNIT_OF_WORK,
  PACIENTE_PORT,
  RELOJ,
  REVOCATION_LIST,
  VALIDADOR_FILIACION,
} from '../ports/tokens';

export interface OtorgarRepresentacionInput {
  pacienteId: string;
  representanteUsuarioId: string;
  solicitadoPor: string;
  alcances?: AlcanceRepresentacion[];
  startsAt?: Date | null;
  endsAt?: Date | null;
  actorRoles?: string[];
  ipOrigin?: string;
  userAgent?: string | null;
}

export interface RevocarRepresentacionInput {
  representacionId: string;
  revocadoPor: string;
  motivo?: string | null;
  actorRoles?: string[];
  ipOrigin?: string;
  userAgent?: string | null;
}

export interface AprobarRepresentacionInput {
  representacionId: string;
  aprobadoPor: string;
  constanciaReferencia: string;
  startsAt?: Date | null;
  endsAt?: Date | null;
  actorRoles?: string[];
  ipOrigin?: string;
  userAgent?: string | null;
}

export interface RechazarRepresentacionInput {
  representacionId: string;
  rechazadoPor: string;
  motivo: string;
  actorRoles?: string[];
  ipOrigin?: string;
  userAgent?: string | null;
}

function validarIntervalo(
  startsAt?: Date | null,
  endsAt?: Date | null,
): { iniciaEn: Date; finalizaEn: Date } {
  if (
    !startsAt ||
    !endsAt ||
    !Number.isFinite(startsAt.getTime()) ||
    !Number.isFinite(endsAt.getTime()) ||
    endsAt.getTime() <= startsAt.getTime()
  ) {
    throw new AppException(
      ERRORES.VALIDATION_ERROR,
      422,
      'Se requiere una vigencia autorizada con inicio y fin válidos; el fin debe ser posterior al inicio.',
    );
  }
  return { iniciaEn: startsAt, finalizaEn: endsAt };
}

function calcularEdad(fechaNacimiento: Date, referencia: Date): number {
  let edad = referencia.getFullYear() - fechaNacimiento.getFullYear();
  const m = referencia.getMonth() - fechaNacimiento.getMonth();
  if (m < 0 || (m === 0 && referencia.getDate() < fechaNacimiento.getDate())) {
    edad--;
  }
  return edad;
}

/**
 * Caso de uso para solicitar, otorgar, verificar, aprobar, rechazar y revocar
 * representaciones de pacientes conforme a FR-015..FR-021, FR-022 y data-model.md §2.9/§2.11.
 */
@Injectable()
export class GestionarRepresentacionUseCase {
  constructor(
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork,
    @Inject(PACIENTE_PORT)
    private readonly pacientes: PacientePort,
    @Inject(VALIDADOR_FILIACION)
    private readonly validadorFiliacion: ValidadorFiliacionPort,
    @Inject(REVOCATION_LIST)
    private readonly revocationList: RevocationList,
    @Inject(AUDITORIA_SERVICE)
    private readonly auditService: AuditoriaServicePort,
    @Inject(RELOJ)
    private readonly reloj: Reloj,
    @Inject(ConfigService)
    private readonly config: ConfigService<Env, true>,
  ) {}

  async otorgar(input: OtorgarRepresentacionInput): Promise<Representacion> {
    const {
      pacienteId,
      representanteUsuarioId,
      solicitadoPor,
      alcances = ['CITAS', 'RESULTADOS'],
      startsAt,
      endsAt,
      actorRoles = [],
      ipOrigin = '0.0.0.0',
      userAgent = null,
    } = input;

    if (!alcances || alcances.length === 0) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Debe especificar al menos un alcance válido para la representación.',
      );
    }

    const paciente = await this.pacientes.findById(pacienteId);
    if (!paciente) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        404,
        'El paciente titular especificado no fue encontrado.',
      );
    }

    // Prohibir auto-representación (el representante no puede ser el mismo usuario titular)
    if (paciente.userId && paciente.userId === representanteUsuarioId) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        400,
        'Un paciente no puede otorgarse representación a sí mismo.',
      );
    }

    const ahora = this.reloj.ahora();
    const edad = calcularEdad(paciente.birthDate, ahora);
    const esMenor = edad < 18;
    const esTitular = Boolean(paciente.userId && paciente.userId === solicitadoPor);
    const esAgenteAdmision = actorRoles.includes('AGENTE_ADMISION');

    // Un representante nunca puede delegar en cadena (FR-019)
    if (actorRoles.includes('REPRESENTANTE') && !esTitular && !esAgenteAdmision) {
      await this.auditarDenegacion(
        solicitadoPor,
        actorRoles,
        'REQUEST_REPRESENTATION',
        pacienteId,
        ipOrigin,
        userAgent,
        { motivo: 'DELEGACION_EN_CADENA_ROL_REPRESENTANTE', patient_id: pacienteId },
      );
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        'Está prohibida la delegación en cadena de la representación.',
      );
    }

    // Evaluar filiación antes de abrir la transacción solo cuando corresponde a un menor solicitado por su padre/madre
    const verificacionMenor =
      !esTitular && !esAgenteAdmision && esMenor && solicitadoPor === representanteUsuarioId
        ? await this.validadorFiliacion.verificarFiliacion(representanteUsuarioId, paciente.id)
        : null;

    try {
      return await this.unitOfWork.execute(async (tx) => {
        // Prohibir delegación en cadena por vínculo activo existente (FR-019)
        if (!esTitular) {
          const repSolicitante = await tx.representaciones.findActive(pacienteId, solicitadoPor);
          if (repSolicitante && representanteUsuarioId !== solicitadoPor) {
            throw new AppException(
              ERRORES.FORBIDDEN_SCOPE,
              403,
              'Está prohibida la delegación en cadena de la representación.',
            );
          }
        }

        // Verificar si ya existe una representación activa y vigente entre las partes
        const existente = await tx.representaciones.findActive(pacienteId, representanteUsuarioId);
        if (existente && existente.estaVigente(ahora)) {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            'Ya existe una representación activa y vigente entre las partes.',
          );
        }

        let estado: EstadoRepresentacion;
        let otorgadoPor: string | null = null;
        let referenciaVerificacion: string | null = null;
        let origenVerificacion: string | null = null;

        if (esTitular && !esMenor) {
          // Escenario 1: El paciente adulto titular otorga voluntariamente representación desde su sesión autenticada
          estado = 'ACTIVA';
          otorgadoPor = solicitadoPor;
          origenVerificacion = 'TITULAR_AUTENTICADO';
          referenciaVerificacion = 'OTORGAMIENTO_DIRECTO_TITULAR';
        } else if (esAgenteAdmision) {
          // Admisión registra la solicitud: nace obligatoriamente en PENDIENTE (auth-api.openapi.yaml §/representations POST).
          // La activación exige el procedimiento formal POST /representations/:id/approve con verificationReference y no auto-aprobación.
          if (solicitadoPor === representanteUsuarioId) {
            throw new AppException(
              ERRORES.FORBIDDEN_SCOPE,
              403,
              'Un agente de admisión no puede registrar una representación a su propio favor desde ventanilla.',
            );
          }
          estado = 'PENDIENTE';
          otorgadoPor = null;
          origenVerificacion = 'ADMISION_SOLICITUD_PENDIENTE';
          referenciaVerificacion = null;
        } else if (verificacionMenor) {
          const entornoProduccion =
            this.config.get('NODE_ENV', { infer: true }) === 'production' ||
            process.env.NODE_ENV === 'production';
          const referenciaLimpia = verificacionMenor.referencia?.trim() ?? '';
          const acreditacionValida =
            verificacionMenor.filiacionAcreditada &&
            verificacionMenor.estado === 'CONFIRMADA' &&
            referenciaLimpia.length > 0 &&
            !(verificacionMenor.esSimulacion && entornoProduccion);

          if (acreditacionValida) {
            // Escenario 7: Filiación y facultad confirmadas con referencia trazable (nunca simulación en producción)
            estado = 'ACTIVA';
            otorgadoPor = solicitadoPor;
            origenVerificacion = verificacionMenor.fuente;
            referenciaVerificacion = referenciaLimpia;
          } else {
            // Identidad sin filiación, verificador externo no disponible o falta evidencia -> queda PENDIENTE de Admisión sin acceso
            estado = 'PENDIENTE';
            otorgadoPor = null;
            origenVerificacion = verificacionMenor.fuente;
            referenciaVerificacion = null;
          }
        } else {
          // Escenario 6: Persona sin facultades acreditadas intenta otorgarse representación
          throw new AppException(
            ERRORES.FORBIDDEN_SCOPE,
            403,
            'El solicitante carece de facultad o relación acreditada sobre el paciente.',
          );
        }

        const intervalo =
          estado === 'ACTIVA'
            ? validarIntervalo(startsAt, endsAt)
            : startsAt && endsAt
              ? validarIntervalo(startsAt, endsAt)
              : null;

        const alcancesUnicos = [...new Set(alcances)];
        const nueva = new Representacion({
          id: randomUUID(),
          pacienteId,
          representanteUsuarioId,
          estado,
          alcances: alcancesUnicos,
          iniciaEn: estado === 'ACTIVA' ? intervalo!.iniciaEn : (intervalo?.iniciaEn ?? null),
          finalizaEn: estado === 'ACTIVA' ? intervalo!.finalizaEn : (intervalo?.finalizaEn ?? null),
          solicitadoPor,
          referenciaVerificacion,
          origenVerificacion,
          otorgadoPor,
          rechazadoPor: null,
          rechazadaEn: null,
          revocadoPor: null,
          revocadaEn: null,
          motivoRechazo: null,
          creadaEn: ahora,
          actualizadaEn: ahora,
        });

        await tx.representaciones.create(nueva);

        await tx.auditoria.append({
          tipoEvento: estado === 'ACTIVA' ? 'REPRESENTATION_APPROVED' : 'REPRESENTATION_REQUESTED',
          actorUsuarioId: solicitadoPor,
          actorRoles,
          accion: estado === 'ACTIVA' ? 'GRANT_REPRESENTATION' : 'REQUEST_REPRESENTATION',
          recursoTipo: 'REPRESENTATION',
          recursoId: nueva.id,
          resultado: 'SUCCESS',
          ipOrigen: ipOrigin,
          userAgent,
          metadata: {
            patient_id: pacienteId,
            representativeUserId: representanteUsuarioId,
            requestedBy: solicitadoPor,
            grantedBy: otorgadoPor,
            status: estado,
            scopes: alcancesUnicos,
            startsAt: nueva.iniciaEn ? nueva.iniciaEn.toISOString() : null,
            endsAt: nueva.finalizaEn ? nueva.finalizaEn.toISOString() : null,
            verificationSource: origenVerificacion,
            verificationReference: referenciaVerificacion,
            filiationSimulated: verificacionMenor?.esSimulacion ?? false,
            filiationStatus: verificacionMenor?.estado ?? null,
          },
        });

        return nueva;
      });
    } catch (error) {
      if (error instanceof AppException && error.getStatus() === 403) {
        await this.auditarDenegacion(
          solicitadoPor,
          actorRoles,
          'REQUEST_REPRESENTATION',
          pacienteId,
          ipOrigin,
          userAgent,
          {
            patient_id: pacienteId,
            representativeUserId: representanteUsuarioId,
            motivo: error.detallePublico,
          },
        );
      }
      if ((error as { code?: string })?.code === '23505') {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          'Ya existe una representación activa entre el paciente y el representante.',
        );
      }
      throw error;
    }
  }

  async aprobar(input: AprobarRepresentacionInput): Promise<Representacion> {
    const {
      representacionId,
      aprobadoPor,
      constanciaReferencia,
      startsAt,
      endsAt,
      actorRoles = ['AGENTE_ADMISION'],
      ipOrigin = '0.0.0.0',
      userAgent = null,
    } = input;

    // Solo personal autorizado con permiso de aprobación (AGENTE_ADMISION en matriz fija) puede aprobar
    if (actorRoles.length > 0 && !actorRoles.includes('AGENTE_ADMISION')) {
      await this.auditarDenegacion(
        aprobadoPor,
        actorRoles,
        'APPROVE_REPRESENTATION',
        representacionId,
        ipOrigin,
        userAgent,
        { motivo: 'ROL_SIN_FACULTAD_APROBACION' },
      );
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        'Solo un agente autorizado de Admisión puede aprobar solicitudes pendientes de representación.',
      );
    }

    const referenciaLimpia = constanciaReferencia?.trim() ?? '';
    if (referenciaLimpia.length === 0) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Se requiere una referencia documental o constancia válida para la aprobación.',
      );
    }

    const ahora = this.reloj.ahora();
    const { iniciaEn, finalizaEn } = validarIntervalo(startsAt, endsAt);

    try {
      return await this.unitOfWork.execute(async (tx) => {
        const representacion = await tx.representaciones.findByIdForUpdate(representacionId);
        if (!representacion) {
          throw new AppException(ERRORES.NOT_FOUND, 404, 'La representación no existe.');
        }

        if (representacion.estado !== 'PENDIENTE') {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            `Solo se pueden aprobar representaciones en estado PENDIENTE (estado actual: ${representacion.estado}).`,
          );
        }

        if (representacion.representanteUsuarioId === aprobadoPor) {
          throw new AppException(
            ERRORES.FORBIDDEN_SCOPE,
            403,
            'El agente de admisión no puede aprobar su propia representación.',
          );
        }

        const existenteActiva = await tx.representaciones.findActive(
          representacion.pacienteId,
          representacion.representanteUsuarioId,
        );
        if (existenteActiva && existenteActiva.id !== representacion.id) {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            'Ya existe una representación activa para ese paciente y representante.',
          );
        }

        const aprobada = representacion.aprobar({
          iniciaEn,
          finalizaEn,
          otorgadoPor: aprobadoPor,
          referenciaVerificacion: referenciaLimpia,
          origenVerificacion: 'ADMISION_PRESENCIAL',
          ahora,
        });

        await tx.representaciones.update(aprobada);

        await tx.auditoria.append({
          tipoEvento: 'REPRESENTATION_APPROVED',
          actorUsuarioId: aprobadoPor,
          actorRoles,
          accion: 'APPROVE_REPRESENTATION',
          recursoTipo: 'REPRESENTATION',
          recursoId: aprobada.id,
          resultado: 'SUCCESS',
          ipOrigen: ipOrigin,
          userAgent,
          metadata: {
            patient_id: aprobada.pacienteId,
            representativeUserId: aprobada.representanteUsuarioId,
            requestedBy: aprobada.solicitadoPor,
            grantedBy: aprobadoPor,
            verificationSource: aprobada.origenVerificacion,
            verificationReference: aprobada.referenciaVerificacion,
            scopes: aprobada.alcances,
            startsAt: aprobada.iniciaEn!.toISOString(),
            endsAt: aprobada.finalizaEn!.toISOString(),
          },
        });

        return aprobada;
      });
    } catch (error) {
      if (error instanceof AppException && error.getStatus() === 403) {
        await this.auditarDenegacion(
          aprobadoPor,
          actorRoles,
          'APPROVE_REPRESENTATION',
          representacionId,
          ipOrigin,
          userAgent,
          { motivo: error.detallePublico },
        );
      }
      if ((error as { code?: string })?.code === '23505') {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          'Ya existe una representación activa para ese paciente y representante.',
        );
      }
      throw error;
    }
  }

  async rechazar(input: RechazarRepresentacionInput): Promise<Representacion> {
    const {
      representacionId,
      rechazadoPor,
      motivo,
      actorRoles = ['AGENTE_ADMISION'],
      ipOrigin = '0.0.0.0',
      userAgent = null,
    } = input;

    if (actorRoles.length > 0 && !actorRoles.includes('AGENTE_ADMISION')) {
      await this.auditarDenegacion(
        rechazadoPor,
        actorRoles,
        'REJECT_REPRESENTATION',
        representacionId,
        ipOrigin,
        userAgent,
        { motivo: 'ROL_SIN_FACULTAD_RECHAZO' },
      );
      throw new AppException(
        ERRORES.FORBIDDEN_SCOPE,
        403,
        'Solo un agente autorizado de Admisión puede rechazar solicitudes pendientes de representación.',
      );
    }

    if (!motivo || motivo.trim().length < 10) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'El motivo de rechazo debe tener al menos 10 caracteres.',
      );
    }

    const ahora = this.reloj.ahora();

    return this.unitOfWork.execute(async (tx) => {
      const representacion = await tx.representaciones.findByIdForUpdate(representacionId);
      if (!representacion) {
        throw new AppException(ERRORES.NOT_FOUND, 404, 'La representación no existe.');
      }

      if (representacion.estado !== 'PENDIENTE') {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          `Solo se pueden rechazar representaciones en estado PENDIENTE (estado actual: ${representacion.estado}).`,
        );
      }

      const rechazada = representacion.rechazar(motivo, ahora, rechazadoPor);
      await tx.representaciones.update(rechazada);

      await tx.auditoria.append({
        tipoEvento: 'REPRESENTATION_REJECTED',
        actorUsuarioId: rechazadoPor,
        actorRoles,
        accion: 'REJECT_REPRESENTATION',
        recursoTipo: 'REPRESENTATION',
        recursoId: rechazada.id,
        resultado: 'SUCCESS',
        ipOrigen: ipOrigin,
        userAgent,
        metadata: {
          patient_id: rechazada.pacienteId,
          representativeUserId: rechazada.representanteUsuarioId,
          requestedBy: rechazada.solicitadoPor,
          rejectedBy: rechazadoPor,
          rejectionReason: rechazada.motivoRechazo,
        },
      });

      return rechazada;
    });
  }

  async revocar(input: RevocarRepresentacionInput): Promise<Representacion> {
    const {
      representacionId,
      revocadoPor,
      motivo = null,
      actorRoles = [],
      ipOrigin = '0.0.0.0',
      userAgent = null,
    } = input;

    if (motivo !== null && motivo !== undefined && motivo.trim().length > 0 && motivo.trim().length < 5) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'El motivo de revocación debe tener al menos 5 caracteres.',
      );
    }

    const ahora = this.reloj.ahora();
    const ttlSesionSegundos =
      this.config.get('SESSION_ABSOLUTE_TTL_SECONDS', { infer: true }) ?? 8 * 3600;

    let revocada!: Representacion;
    try {
      revocada = await this.unitOfWork.execute(async (tx) => {
        const representacion = await tx.representaciones.findByIdForUpdate(representacionId);
        if (!representacion) {
          throw new AppException(ERRORES.NOT_FOUND, 404, 'La representación no existe.');
        }

        if (representacion.esTerminal()) {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            `La representación ya se encuentra en estado terminal: ${representacion.estado}.`,
          );
        }

        if (representacion.estado !== 'ACTIVA') {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            `Solo se puede revocar una representación ACTIVA (estado actual: ${representacion.estado}).`,
          );
        }

        const paciente = await this.pacientes.findById(representacion.pacienteId);
        const esTitular = Boolean(paciente?.userId && paciente.userId === revocadoPor);
        const esPropioRepresentante = revocadoPor === representacion.representanteUsuarioId;
        const esGestorAutorizado =
          actorRoles.includes('ADMINISTRADOR') || actorRoles.includes('AGENTE_ADMISION');

        if (!esTitular && !esPropioRepresentante && !esGestorAutorizado) {
          throw new AppException(
            ERRORES.FORBIDDEN_SCOPE,
            403,
            'No cuenta con permisos para revocar esta representación.',
          );
        }

        const actualizada = representacion.revocar(revocadoPor, ahora);
        await tx.representaciones.update(actualizada);

        await tx.auditoria.append({
          tipoEvento: 'REPRESENTATION_REVOKED',
          actorUsuarioId: revocadoPor,
          actorRoles,
          accion: 'REVOKE_REPRESENTATION',
          recursoTipo: 'REPRESENTATION',
          recursoId: actualizada.id,
          resultado: 'SUCCESS',
          ipOrigen: ipOrigin,
          userAgent,
          metadata: {
            patient_id: actualizada.pacienteId,
            representativeUserId: actualizada.representanteUsuarioId,
            revokedBy: revocadoPor,
            reason: motivo?.trim() || null,
          },
        });

        return actualizada;
      });
    } catch (error) {
      if (error instanceof AppException && error.getStatus() === 403) {
        await this.auditarDenegacion(
          revocadoPor,
          actorRoles,
          'REVOKE_REPRESENTATION',
          representacionId,
          ipOrigin,
          userAgent,
          { motivo: error.detallePublico },
        );
      }
      throw error;
    }

    // Propagar revocación inmediata en Redis (SC-003 / FR-018) tras confirmar la transacción PostgreSQL
    await this.revocationList.revokeRepresentation(revocada.id, ttlSesionSegundos);
    return revocada;
  }

  private async auditarDenegacion(
    actorUsuarioId: string,
    actorRoles: string[],
    accion: string,
    recursoId: string,
    ipOrigin: string,
    userAgent: string | null,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditService.append({
      tipoEvento: 'ACCESS_DENIED',
      actorUsuarioId,
      actorRoles,
      accion,
      recursoTipo: 'REPRESENTATION',
      recursoId,
      resultado: 'DENIED',
      ipOrigen: ipOrigin,
      userAgent,
      metadata,
    });
  }
}
