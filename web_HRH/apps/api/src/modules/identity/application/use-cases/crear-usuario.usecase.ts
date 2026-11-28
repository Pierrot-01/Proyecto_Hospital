import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { CreateUserRequest, UserSummary } from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { RolCode } from '../../domain/entities/rol';
import { Usuario } from '../../domain/entities/usuario';
import { Correo } from '../../domain/value-objects/correo';
import { DocumentoIdentidad } from '../../domain/value-objects/documento-identidad';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work.port';
import type { PasswordHasher } from '../ports/password-hasher.port';
import type { Reloj } from '../ports/reloj.port';
import {
  IDENTITY_UNIT_OF_WORK,
  PASSWORD_HASHER,
  RELOJ,
} from '../ports/tokens';

export interface CrearUsuarioInput {
  request: CreateUserRequest;
  actorUserId: string;
  actorRoles: string[];
  ipOrigin: string;
  userAgent?: string | null;
}

export function usuarioAUserSummary(usuario: Usuario, roles: RolCode[]): UserSummary {
  return {
    id: usuario.id,
    documentType: usuario.tipoDocumento,
    documentNumber: usuario.numeroDocumento,
    firstName: usuario.nombres,
    lastName: usuario.apellidos,
    email: usuario.email ?? null,
    phone: usuario.telefono ?? null,
    status: usuario.estado,
    roles,
    lockedUntil: usuario.bloqueadoHasta ? usuario.bloqueadoHasta.toISOString() : null,
    lastLoginAt: usuario.ultimoAccesoEn ? usuario.ultimoAccesoEn.toISOString() : null,
    createdAt: usuario.creadoEn.toISOString(),
    updatedAt: usuario.actualizadoEn.toISOString(),
  };
}

@Injectable()
export class CrearUsuarioUseCase {
  constructor(
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher: PasswordHasher,
    @Inject(RELOJ)
    private readonly reloj: Reloj,
  ) {}

  async execute(input: CrearUsuarioInput): Promise<UserSummary> {
    const { request } = input;
    const documento = DocumentoIdentidad.crear(request.documentType, request.documentNumber);
    const correoNormalizado = request.email ? Correo.crear(request.email).direccion : null;

    const ahora = this.reloj.ahora();
    const id = randomUUID();

    // Marcador criptográfico inerte e impredecible (NO es una contraseña utilizable ni predeterminada).
    // La cuenta nace en estado INACTIVO (auth-api.openapi.yaml §/users POST, data-model.md §2.1, quickstart V-07)
    // con passwordChangedAt = null; al activarse se emite un enlace de un solo uso vía Outbox.
    const entropiaInerte = randomBytes(32).toString('base64url');
    const passwordHashInerte = await this.passwordHasher.hash(entropiaInerte);

    const nuevoUsuario = Usuario.crear({
      id,
      tipoDocumento: documento.tipoDocumento,
      numeroDocumento: documento.numeroDocumento,
      nombres: request.firstName.trim(),
      apellidos: request.lastName.trim(),
      email: correoNormalizado,
      telefono: request.phone ?? null,
      passwordHash: passwordHashInerte,
      ahora,
    });

    const rolesUnicos = [...new Set(request.roles)];

    try {
      await this.unitOfWork.execute(async (tx) => {
        const existenteDoc = await tx.usuarios.findByDocument(
          documento.tipoDocumento,
          documento.numeroDocumento,
        );
        if (existenteDoc) {
          throw new AppException(
            ERRORES.CONFLICT,
            409,
            'No fue posible registrar la cuenta porque el documento o correo indicado entra en conflicto con un registro existente.',
          );
        }

        if (correoNormalizado) {
          const existenteEmail = await tx.usuarios.findByEmail(correoNormalizado);
          if (existenteEmail) {
            throw new AppException(
              ERRORES.CONFLICT,
              409,
              'No fue posible registrar la cuenta porque el documento o correo indicado entra en conflicto con un registro existente.',
            );
          }
        }

        await tx.usuarios.create(nuevoUsuario);
        await tx.roles.assignRoles(nuevoUsuario.id, rolesUnicos, input.actorUserId);

        await tx.auditoria.append({
          tipoEvento: 'ACCOUNT_CREATED',
          actorUsuarioId: input.actorUserId,
          actorRoles: input.actorRoles,
          accion: 'CREAR_USUARIO',
          recursoTipo: 'USER',
          recursoId: nuevoUsuario.id,
          resultado: 'SUCCESS',
          ipOrigen: input.ipOrigin,
          userAgent: input.userAgent ?? null,
          metadata: {
            documentType: nuevoUsuario.tipoDocumento,
            initialStatus: nuevoUsuario.estado,
            hasEmail: correoNormalizado !== null,
            roles: rolesUnicos,
          },
        });
      });
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }
      if ((error as { code?: string })?.code === '23505') {
        throw new AppException(
          ERRORES.CONFLICT,
          409,
          'No fue posible registrar la cuenta porque el documento o correo indicado entra en conflicto con un registro existente.',
        );
      }
      throw error;
    }

    return usuarioAUserSummary(nuevoUsuario, rolesUnicos);
  }
}
