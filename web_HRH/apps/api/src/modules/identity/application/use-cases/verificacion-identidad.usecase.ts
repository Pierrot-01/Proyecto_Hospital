import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  IdentityVerificationFiles,
  IdentityVerificationItem,
  MyIdentityVerification,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../ports/auditoria.service.port';
import type { EvidenceStorage } from '../ports/evidence-storage.port';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work.port';
import type { RegistroRepository } from '../ports/registro.repository';
import type { Reloj } from '../ports/reloj.port';
import {
  AUDITORIA_SERVICE,
  EVIDENCE_STORAGE,
  IDENTITY_UNIT_OF_WORK,
  REGISTRO_REPOSITORY,
  RELOJ,
} from '../ports/tokens';

export interface ImagenVerificacion {
  contenido: Buffer;
  mimeType: 'image/jpeg' | 'image/png';
}

export interface ContextoActor {
  userId: string;
  roles: string[];
  ipOrigin: string;
  userAgent: string | null;
}

const VIGENCIA_URL_SEGUNDOS = 300;

const extension = (mime: ImagenVerificacion['mimeType']): string =>
  mime === 'image/png' ? 'png' : 'jpg';

/**
 * Spec 008 · HU-R4 y HU-R5: solicitud de verificación de identidad (fotos del DNI y selfie)
 * y su revisión por el agente de admisión. Aprobar eleva la cuenta a N2 (acceso a resultados).
 */
@Injectable()
export class VerificacionIdentidadUseCase {
  constructor(
    @Inject(IDENTITY_UNIT_OF_WORK) private readonly unitOfWork: IdentityUnitOfWork,
    @Inject(REGISTRO_REPOSITORY) private readonly registro: RegistroRepository,
    @Inject(EVIDENCE_STORAGE) private readonly storage: EvidenceStorage,
    @Inject(AUDITORIA_SERVICE) private readonly auditoria: AuditoriaServicePort,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async miEstado(userId: string): Promise<MyIdentityVerification> {
    const [datos, solicitud] = await Promise.all([
      this.registro.findRegistro(userId),
      this.registro.findUltimaSolicitud(userId),
    ]);
    return {
      accessLevel: datos?.nivel ?? 'N2',
      request: solicitud
        ? {
            id: solicitud.id,
            status: solicitud.estado,
            rejectionReason: solicitud.motivoRechazo,
            createdAt: solicitud.creadoEn.toISOString(),
            reviewedAt: solicitud.revisadoEn ? solicitud.revisadoEn.toISOString() : null,
          }
        : null,
    };
  }

  async solicitar(
    actor: ContextoActor,
    imagenes: { anverso: ImagenVerificacion; reverso: ImagenVerificacion; selfie: ImagenVerificacion },
  ): Promise<MyIdentityVerification> {
    const datos = await this.registro.findRegistro(actor.userId);
    if (!datos || datos.nivel === 'N2') {
      throw new AppException(ERRORES.CONFLICT, 409, 'Su identidad ya está verificada.');
    }
    if (await this.registro.findSolicitudPendiente(actor.userId)) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        'Ya tiene una solicitud en revisión. Le avisaremos cuando Admisión la resuelva.',
      );
    }

    const id = randomUUID();
    const base = `identidad/${actor.userId}/${id}`;
    const claves = {
      anverso: `${base}/dni-anverso.${extension(imagenes.anverso.mimeType)}`,
      reverso: `${base}/dni-reverso.${extension(imagenes.reverso.mimeType)}`,
      selfie: `${base}/selfie.${extension(imagenes.selfie.mimeType)}`,
    };
    await this.storage.putObject(claves.anverso, imagenes.anverso.contenido, imagenes.anverso.mimeType);
    await this.storage.putObject(claves.reverso, imagenes.reverso.contenido, imagenes.reverso.mimeType);
    await this.storage.putObject(claves.selfie, imagenes.selfie.contenido, imagenes.selfie.mimeType);

    const ahora = this.reloj.ahora();
    await this.unitOfWork.execute(async (tx) => {
      await tx.registro.crearSolicitud({
        id,
        userId: actor.userId,
        claveAnverso: claves.anverso,
        claveReverso: claves.reverso,
        claveSelfie: claves.selfie,
        ahora,
      });
      await tx.auditoria.append({
        tipoEvento: 'IDENTITY_VERIFICATION_REQUESTED',
        actorUsuarioId: actor.userId,
        actorRoles: actor.roles,
        accion: 'SOLICITAR_VERIFICACION_IDENTIDAD',
        recursoTipo: 'EVIDENCE',
        recursoId: id,
        resultado: 'SUCCESS',
        ipOrigen: actor.ipOrigin,
        userAgent: actor.userAgent,
      });
    });

    return this.miEstado(actor.userId);
  }

  async listarPendientes(): Promise<IdentityVerificationItem[]> {
    const pendientes = await this.registro.listarPendientes();
    return pendientes.map((s) => ({
      id: s.id,
      userId: s.userId,
      documentType: s.documentType as IdentityVerificationItem['documentType'],
      documentNumber: s.documentNumber,
      fullName: s.nombreCompleto,
      status: s.estado,
      createdAt: s.creadoEn.toISOString(),
    }));
  }

  async archivos(id: string, actor: ContextoActor): Promise<IdentityVerificationFiles> {
    const solicitud = await this.registro.findSolicitud(id);
    if (!solicitud) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'La solicitud no existe.');
    }
    const firmar = (objectKey: string): Promise<string> =>
      this.storage.presignGet({ objectKey, expiresInSeconds: VIGENCIA_URL_SEGUNDOS });
    const [documentFrontUrl, documentBackUrl, selfieUrl] = await Promise.all([
      firmar(solicitud.claveAnverso),
      firmar(solicitud.claveReverso),
      firmar(solicitud.claveSelfie),
    ]);

    await this.auditoria.append({
      tipoEvento: 'EVIDENCE_ACCESS',
      actorUsuarioId: actor.userId,
      actorRoles: actor.roles,
      accion: 'VER_FOTOS_VERIFICACION_IDENTIDAD',
      recursoTipo: 'EVIDENCE',
      recursoId: id,
      resultado: 'SUCCESS',
      ipOrigen: actor.ipOrigin,
      userAgent: actor.userAgent,
      metadata: { titular: solicitud.userId },
    });

    return { documentFrontUrl, documentBackUrl, selfieUrl, expiresInSeconds: VIGENCIA_URL_SEGUNDOS };
  }

  async aprobar(id: string, actor: ContextoActor): Promise<void> {
    await this.resolver(id, actor, 'APROBADA', null);
  }

  async rechazar(id: string, motivo: string, actor: ContextoActor): Promise<void> {
    await this.resolver(id, actor, 'RECHAZADA', motivo.trim());
  }

  private async resolver(
    id: string,
    actor: ContextoActor,
    estado: 'APROBADA' | 'RECHAZADA',
    motivo: string | null,
  ): Promise<void> {
    const ahora = this.reloj.ahora();
    await this.unitOfWork.execute(async (tx) => {
      const solicitud = await tx.registro.findSolicitudParaActualizar(id);
      if (!solicitud) {
        throw new AppException(ERRORES.NOT_FOUND, 404, 'La solicitud no existe.');
      }
      if (solicitud.estado !== 'PENDIENTE') {
        throw new AppException(ERRORES.CONFLICT, 409, 'La solicitud ya fue resuelta.');
      }
      if (solicitud.userId === actor.userId) {
        throw new AppException(
          ERRORES.FORBIDDEN_SCOPE,
          403,
          'No puede resolver su propia solicitud de verificación.',
        );
      }

      await tx.registro.resolverSolicitud({ id, estado, revisadoPor: actor.userId, motivo, ahora });
      if (estado === 'APROBADA') {
        await tx.registro.elevarANivel2(solicitud.userId, actor.userId, ahora);
      }

      await tx.auditoria.append({
        tipoEvento:
          estado === 'APROBADA' ? 'IDENTITY_VERIFICATION_APPROVED' : 'IDENTITY_VERIFICATION_REJECTED',
        actorUsuarioId: actor.userId,
        actorRoles: actor.roles,
        accion: estado === 'APROBADA' ? 'APROBAR_VERIFICACION_IDENTIDAD' : 'RECHAZAR_VERIFICACION_IDENTIDAD',
        recursoTipo: 'USER',
        recursoId: solicitud.userId,
        resultado: 'SUCCESS',
        ipOrigen: actor.ipOrigin,
        userAgent: actor.userAgent,
        metadata: { solicitudId: id, ...(motivo ? { motivo } : {}) },
      });
    });
  }
}
