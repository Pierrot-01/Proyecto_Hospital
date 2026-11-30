import { randomInt, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  RegisterPatientAtDeskRequest,
  RegisterPatientAtDeskResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { Usuario } from '../../domain/entities/usuario';
import { Correo } from '../../domain/value-objects/correo';
import { DocumentoIdentidad } from '../../domain/value-objects/documento-identidad';
import type { IdentityTransaction, IdentityUnitOfWork } from '../ports/identity-unit-of-work.port';
import type { PasswordHasher } from '../ports/password-hasher.port';
import type { Reloj } from '../ports/reloj.port';
import { IDENTITY_UNIT_OF_WORK, PASSWORD_HASHER, RELOJ } from '../ports/tokens';

/** Vigencia de la clave temporal impresa en la Boleta de acceso. */
export const VIGENCIA_CLAVE_TEMPORAL_HORAS = 72;

// Sin caracteres ambiguos (0/O, 1/l/I) para leerla bien en papel.
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/** Clave temporal legible de 14 caracteres (p. ej. `Kp7m-Qx3r-Tz9w`), con aleatoriedad criptográfica. */
export function generarClaveTemporal(): string {
  const bloque = (): string =>
    Array.from({ length: 4 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
  return `${bloque()}-${bloque()}-${bloque()}`;
}

export interface RegistrarPacienteVentanillaInput {
  request: RegisterPatientAtDeskRequest;
  actorUserId: string;
  actorRoles: string[];
  ipOrigin: string;
  userAgent: string | null;
}

/**
 * Spec 008 · HU-R1: el agente de admisión registra a un paciente en ventanilla tras validar
 * su documento en persona. La cuenta nace verificada (N2) con una clave temporal que se
 * muestra una sola vez y debe cambiarse en el primer inicio de sesión.
 *
 * Si el documento ya tiene cuenta de paciente, no se duplica: se eleva a N2 y, si aún usaba
 * una clave temporal, se emite una nueva.
 */
@Injectable()
export class RegistrarPacienteVentanillaUseCase {
  constructor(
    @Inject(IDENTITY_UNIT_OF_WORK) private readonly unitOfWork: IdentityUnitOfWork,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async execute(input: RegistrarPacienteVentanillaInput): Promise<RegisterPatientAtDeskResponse> {
    const { request } = input;
    const documento = DocumentoIdentidad.crear(request.documentType, request.documentNumber);
    const correo = request.email ? Correo.crear(request.email).direccion : null;
    const ahora = this.reloj.ahora();
    const venceEn = new Date(ahora.getTime() + VIGENCIA_CLAVE_TEMPORAL_HORAS * 3_600_000);
    const nombres = request.firstName.trim();
    const apellidos = request.lastName.trim();

    const claveTemporal = generarClaveTemporal();
    const hashClave = await this.hasher.hash(claveTemporal);

    return this.unitOfWork.execute(async (tx) => {
      const existente = await tx.usuarios.findByDocument(
        documento.tipoDocumento,
        documento.numeroDocumento,
      );

      if (existente) {
        const roles = await tx.usuarios.findRoles(existente.id);
        if (!roles.includes('PACIENTE')) {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            'El documento pertenece a una cuenta de personal del hospital. Gestiónela desde Administración.',
          );
        }

        const registro = await tx.registro.findRegistro(existente.id);
        const reemitirClave = registro?.debeCambiarPassword === true;
        if (reemitirClave) {
          await tx.usuarios.save(existente.conPassword(hashClave, ahora));
        }
        await tx.registro.guardarRegistro({
          userId: existente.id,
          nivel: 'N2',
          origen: registro?.origen ?? 'VENTANILLA',
          debeCambiarPassword: reemitirClave,
          claveTemporalVenceEn: reemitirClave ? venceEn : null,
          registradoPor: input.actorUserId,
          verificadoPor: input.actorUserId,
          ahora,
        });
        const patientId = await this.asegurarFicha(tx, existente.id, {
          tipoDocumento: documento.tipoDocumento,
        numeroDocumento: documento.numeroDocumento,
          nombres: existente.nombres,
          apellidos: existente.apellidos,
          fechaNacimiento: request.birthDate,
        });

        await this.auditar(tx, input, existente.id, { existente: true, reemitioClave: reemitirClave });
        return {
          userId: existente.id,
          patientId,
          documentType: documento.tipoDocumento,
          documentNumber: documento.numeroDocumento,
          fullName: `${existente.nombres} ${existente.apellidos}`.trim(),
          accessLevel: 'N2',
          temporaryPassword: reemitirClave ? claveTemporal : null,
          temporaryPasswordExpiresAt: reemitirClave ? venceEn.toISOString() : null,
          alreadyRegistered: true,
        };
      }

      if (correo && (await tx.usuarios.findByEmail(correo))) {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          'El correo indicado ya está registrado en otra cuenta. Use otro correo o déjelo en blanco.',
        );
      }

      const usuario = Usuario.crear({
        id: randomUUID(),
        tipoDocumento: documento.tipoDocumento,
        numeroDocumento: documento.numeroDocumento,
        nombres,
        apellidos,
        email: correo,
        telefono: request.phone ?? null,
        passwordHash: hashClave,
        ahora,
      })
        .conPassword(hashClave, ahora)
        .conEstado('ACTIVO', ahora);

      await tx.usuarios.create(usuario);
      await tx.roles.assignRoles(usuario.id, ['PACIENTE'], input.actorUserId);
      await tx.registro.guardarRegistro({
        userId: usuario.id,
        nivel: 'N2',
        origen: 'VENTANILLA',
        debeCambiarPassword: true,
        claveTemporalVenceEn: venceEn,
        registradoPor: input.actorUserId,
        verificadoPor: input.actorUserId,
        ahora,
      });
      const patientId = await this.asegurarFicha(tx, usuario.id, {
        tipoDocumento: documento.tipoDocumento,
        numeroDocumento: documento.numeroDocumento,
        nombres,
        apellidos,
        fechaNacimiento: request.birthDate,
      });

      await this.auditar(tx, input, usuario.id, { existente: false, reemitioClave: true });
      return {
        userId: usuario.id,
        patientId,
        documentType: documento.tipoDocumento,
        documentNumber: documento.numeroDocumento,
        fullName: `${nombres} ${apellidos}`,
        accessLevel: 'N2',
        temporaryPassword: claveTemporal,
        temporaryPasswordExpiresAt: venceEn.toISOString(),
        alreadyRegistered: false,
      };
    });
  }

  /** Vincula la ficha de paciente existente o crea una nueva (la reserva de citas la necesita). */
  private async asegurarFicha(
    tx: IdentityTransaction,
    userId: string,
    datos: {
      tipoDocumento: string;
      numeroDocumento: string;
      nombres: string;
      apellidos: string;
      fechaNacimiento: string;
    },
  ): Promise<string> {
    const ficha = await tx.registro.findFichaPorDocumento(datos.tipoDocumento, datos.numeroDocumento);
    if (ficha) {
      if (ficha.userId && ficha.userId !== userId) {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          'La ficha de este documento ya está vinculada a otra cuenta. Comuníquese con Administración.',
        );
      }
      if (!ficha.userId) await tx.registro.vincularFicha(ficha.id, userId);
      return ficha.id;
    }
    const id = randomUUID();
    await tx.registro.crearFicha({
      id,
      userId,
      tipo: datos.tipoDocumento,
      numero: datos.numeroDocumento,
      nombres: datos.nombres,
      apellidos: datos.apellidos,
      fechaNacimiento: datos.fechaNacimiento,
    });
    return id;
  }

  private async auditar(
    tx: IdentityTransaction,
    input: RegistrarPacienteVentanillaInput,
    userId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await tx.auditoria.append({
      tipoEvento: 'PATIENT_REGISTERED',
      actorUsuarioId: input.actorUserId,
      actorRoles: input.actorRoles,
      accion: 'REGISTRAR_PACIENTE_VENTANILLA',
      recursoTipo: 'USER',
      recursoId: userId,
      resultado: 'SUCCESS',
      ipOrigen: input.ipOrigin,
      userAgent: input.userAgent,
      metadata: { origen: 'VENTANILLA', nivel: 'N2', ...metadata },
    });
  }
}
