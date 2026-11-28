import type { MeResponse } from '@hhrh/contracts';
import type { RolCode } from '../../domain/entities/rol';
import type { Usuario } from '../../domain/entities/usuario';
import { permisosParaRoles } from '../../domain/services/matriz-permisos';

export function presentarMe(usuario: Usuario, roles: RolCode[]): MeResponse {
  return {
    id: usuario.id,
    documentType: usuario.tipoDocumento,
    documentNumber: usuario.numeroDocumento,
    firstName: usuario.nombres,
    lastName: usuario.apellidos,
    email: usuario.email,
    status: usuario.estado,
    roles,
    permissions: permisosParaRoles(roles),
    lastLoginAt: usuario.ultimoAccesoEn ? usuario.ultimoAccesoEn.toISOString() : null,
  };
}
