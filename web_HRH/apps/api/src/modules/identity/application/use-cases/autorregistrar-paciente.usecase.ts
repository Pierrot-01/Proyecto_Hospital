import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SelfRegisterRequest } from '@hhrh/contracts';
import type { Env } from '../../../../shared/config/env.schema';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { Usuario } from '../../domain/entities/usuario';
import { Correo } from '../../domain/value-objects/correo';
import { DocumentoIdentidad } from '../../domain/value-objects/documento-identidad';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work.port';
import type { PasswordHasher } from '../ports/password-hasher.port';
import type { Reloj } from '../ports/reloj.port';
import type { TokenService } from '../ports/token-service.port';
import type { ValidadorIdentidadPort } from '../ports/validador-identidad.port';
import {
  IDENTITY_UNIT_OF_WORK,
  PASSWORD_HASHER,
  RELOJ,
  TOKEN_SERVICE,
  VALIDADOR_IDENTIDAD,
} from '../ports/tokens';

export interface AutorregistrarPacienteInput {
  request: SelfRegisterRequest;
  ipOrigin: string;
  userAgent: string | null;
}

/**
 * Spec 008 · HU-R3: autorregistro web.
 *
 * - Valida el documento con su fecha de emisión (validador de identidad simulado).
 * - La cuenta nace en nivel N1 (solo citas) y sin contraseña: la persona la define desde el
 *   enlace de un solo uso enviado al correo, lo que además confirma que el correo es suyo.
 * - La respuesta es siempre la misma, exista o no el documento, para no revelar qué DNI
 *   tienen cuenta (enumeración).
 */
@Injectable()
export class AutorregistrarPacienteUseCase {
  constructor(
    @Inject(IDENTITY_UNIT_OF_WORK) private readonly unitOfWork: IdentityUnitOfWork,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(VALIDADOR_IDENTIDAD) private readonly validador: ValidadorIdentidadPort,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(input: AutorregistrarPacienteInput): Promise<void> {
    const { request } = input;
    const documento = DocumentoIdentidad.crear(request.documentType, request.documentNumber);

    const valido = await this.validador.verificar({
      tipoDocumento: documento.tipoDocumento,
      numeroDocumento: documento.numeroDocumento,
      fechaEmision: request.documentIssueDate,
      fechaNacimiento: request.birthDate,
    });
    if (!valido) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'No pudimos validar los datos de su documento. Revise el número y la fecha de emisión, o acuda a ventanilla.',
      );
    }

    const correo = Correo.crear(request.email).direccion;
    const ahora = this.reloj.ahora();
    const ttlMinutos = this.config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true });
    // Contraseña inerte: la cuenta no puede iniciar sesión hasta que la persona defina la suya.
    const hashInerte = await this.hasher.hash(randomBytes(32).toString('base64url'));

    await this.unitOfWork.execute(async (tx) => {
      const existente = await tx.usuarios.findByDocument(
        documento.tipoDocumento,
        documento.numeroDocumento,
      );
      const ficha = await tx.registro.findFichaPorDocumento(
        documento.tipoDocumento,
        documento.numeroDocumento,
      );
      const correoOcupado = await tx.usuarios.findByEmail(correo);

      if (existente || correoOcupado || (ficha && ficha.userId)) {
        // Respuesta genérica: no se revela si el documento o el correo ya existen.
        await tx.auditoria.append({
          tipoEvento: 'ACCOUNT_CREATED',
          actorUsuarioId: null,
          actorRoles: [],
          accion: 'AUTORREGISTRO_PACIENTE',
          recursoTipo: 'USER',
          recursoId: existente?.id ?? null,
          resultado: 'DENIED',
          ipOrigen: input.ipOrigin,
          userAgent: input.userAgent,
          metadata: { motivo: 'DOCUMENTO_O_CORREO_EXISTENTE' },
        });
        return;
      }

      const usuario = Usuario.crear({
        id: randomUUID(),
        tipoDocumento: documento.tipoDocumento,
        numeroDocumento: documento.numeroDocumento,
        nombres: request.firstName.trim(),
        apellidos: request.lastName.trim(),
        email: correo,
        telefono: request.phone ?? null,
        passwordHash: hashInerte,
        ahora,
      }).conEstado('ACTIVO', ahora);

      await tx.usuarios.create(usuario);
      await tx.roles.assignRoles(usuario.id, ['PACIENTE']);
      await tx.registro.guardarRegistro({
        userId: usuario.id,
        nivel: 'N1',
        origen: 'WEB',
        debeCambiarPassword: false,
        claveTemporalVenceEn: null,
        registradoPor: null,
        verificadoPor: null,
        ahora,
      });

      if (ficha) {
        await tx.registro.vincularFicha(ficha.id, usuario.id);
      } else {
        await tx.registro.crearFicha({
          id: randomUUID(),
          userId: usuario.id,
          tipo: documento.tipoDocumento,
          numero: documento.numeroDocumento,
          nombres: usuario.nombres,
          apellidos: usuario.apellidos,
          fechaNacimiento: request.birthDate,
        });
      }

      // Enlace de un solo uso para definir la contraseña (mismo mecanismo que la activación).
      const token = randomBytes(32).toString('base64url');
      const expiraEn = new Date(ahora.getTime() + ttlMinutos * 60_000);
      await tx.tokensReset.create({
        id: randomUUID(),
        userId: usuario.id,
        tokenHash: this.tokens.hashRefresh(token),
        requestedIp: input.ipOrigin,
        expiresAt: expiraEn,
        ahora,
      });
      await tx.outbox.enqueue('PASSWORD_RESET_REQUESTED', {
        usuario_id: usuario.id,
        email: correo,
        token,
        expira_en: expiraEn.toISOString(),
      });

      await tx.auditoria.append({
        tipoEvento: 'PATIENT_REGISTERED',
        actorUsuarioId: usuario.id,
        actorRoles: ['PACIENTE'],
        accion: 'AUTORREGISTRO_PACIENTE',
        recursoTipo: 'USER',
        recursoId: usuario.id,
        resultado: 'SUCCESS',
        ipOrigen: input.ipOrigin,
        userAgent: input.userAgent,
        metadata: { origen: 'WEB', nivel: 'N1' },
      });
    });
  }
}
