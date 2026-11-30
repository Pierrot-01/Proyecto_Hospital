import type { AlcancePermiso } from '../entities/permiso';
import type { RolCode } from '../entities/rol';

export interface DefinicionPermiso {
  codigo: string;
  recurso: string;
  accion: string;
  alcance: AlcancePermiso;
  descripcion: string;
}

export const PERMISOS: readonly DefinicionPermiso[] = [
  { codigo: 'session:create', recurso: 'session', accion: 'create', alcance: 'GLOBAL', descripcion: 'Iniciar sesión' },
  { codigo: 'session:read:self', recurso: 'session', accion: 'read', alcance: 'SELF', descripcion: 'Consultar sesiones propias' },
  { codigo: 'session:revoke:self', recurso: 'session', accion: 'revoke', alcance: 'SELF', descripcion: 'Revocar sesiones propias' },
  { codigo: 'session:revoke:any', recurso: 'session', accion: 'revoke', alcance: 'GLOBAL', descripcion: 'Revocar sesiones de cualquier usuario' },
  { codigo: 'password:change:self', recurso: 'password', accion: 'change', alcance: 'SELF', descripcion: 'Cambiar la contraseña propia' },
  { codigo: 'patient:read:self', recurso: 'patient', accion: 'read', alcance: 'SELF', descripcion: 'Consultar datos propios' },
  { codigo: 'patient:read:represented', recurso: 'patient', accion: 'read', alcance: 'REPRESENTED', descripcion: 'Consultar datos representados' },
  { codigo: 'patient:read:assigned', recurso: 'patient', accion: 'read', alcance: 'ASSIGNED', descripcion: 'Consultar pacientes asignados' },
  { codigo: 'patient:manage', recurso: 'patient', accion: 'manage', alcance: 'GLOBAL', descripcion: 'Gestionar pacientes' },
  { codigo: 'appointment:read:self', recurso: 'appointment', accion: 'read', alcance: 'SELF', descripcion: 'Consultar citas propias' },
  { codigo: 'appointment:read:represented', recurso: 'appointment', accion: 'read', alcance: 'REPRESENTED', descripcion: 'Consultar citas representadas' },
  { codigo: 'appointment:manage', recurso: 'appointment', accion: 'manage', alcance: 'GLOBAL', descripcion: 'Gestionar citas' },
  { codigo: 'lab_result:write', recurso: 'lab_result', accion: 'write', alcance: 'ASSIGNED', descripcion: 'Registrar resultados de laboratorio' },
  { codigo: 'imaging_study:write', recurso: 'imaging_study', accion: 'write', alcance: 'ASSIGNED', descripcion: 'Registrar estudios de imágenes' },
  { codigo: 'report:read:assigned', recurso: 'report', accion: 'read', alcance: 'ASSIGNED', descripcion: 'Consultar informes asignados' },
  { codigo: 'report:read:self', recurso: 'report', accion: 'read', alcance: 'SELF', descripcion: 'Consultar informes propios' },
  { codigo: 'report:read:represented', recurso: 'report', accion: 'read', alcance: 'REPRESENTED', descripcion: 'Consultar informes representados' },
  { codigo: 'report:validate', recurso: 'report', accion: 'validate', alcance: 'ASSIGNED', descripcion: 'Validar informes' },
  { codigo: 'report:sign', recurso: 'report', accion: 'sign', alcance: 'ASSIGNED', descripcion: 'Firmar informes' },
  { codigo: 'user:manage', recurso: 'user', accion: 'manage', alcance: 'GLOBAL', descripcion: 'Gestionar cuentas' },
  { codigo: 'role:assign', recurso: 'role', accion: 'assign', alcance: 'GLOBAL', descripcion: 'Asignar roles' },
  { codigo: 'representation:request:self', recurso: 'representation', accion: 'request', alcance: 'SELF', descripcion: 'Solicitar representación' },
  { codigo: 'representation:approve', recurso: 'representation', accion: 'approve', alcance: 'GLOBAL', descripcion: 'Aprobar representaciones' },
  { codigo: 'representation:revoke:self', recurso: 'representation', accion: 'revoke', alcance: 'SELF', descripcion: 'Revocar representaciones propias' },
  { codigo: 'audit:read:scoped', recurso: 'audit', accion: 'read', alcance: 'SCOPED', descripcion: 'Consultar auditoría dentro del alcance' },
  { codigo: 'audit:scope:manage', recurso: 'audit_scope', accion: 'manage', alcance: 'GLOBAL', descripcion: 'Gestionar alcances de auditoría' },
  { codigo: 'patient:register', recurso: 'patient', accion: 'register', alcance: 'GLOBAL', descripcion: 'Registrar cuentas de pacientes en ventanilla' },
  { codigo: 'identity:verify', recurso: 'identity', accion: 'verify', alcance: 'GLOBAL', descripcion: 'Revisar solicitudes de verificación de identidad' },
  { codigo: 'identity:request', recurso: 'identity', accion: 'request', alcance: 'SELF', descripcion: 'Solicitar la verificación de la propia identidad' },
] as const;

const BASE_SESION: RolCode[] = ['PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION', 'LABORATORIO', 'IMAGENES', 'VALIDADOR', 'MEDICO', 'ADMINISTRADOR', 'AUDITOR'];

const PERMISOS_BASE = [
  'session:create',
  'session:read:self',
  'session:revoke:self',
  'password:change:self',
];

export const MATRIZ_PERMISOS: Readonly<Record<RolCode, readonly string[]>> = {
  PACIENTE: [
    ...PERMISOS_BASE,
    'patient:read:self',
    'appointment:read:self',
    'report:read:self',
    'representation:request:self',
    'representation:revoke:self',
    'identity:request',
  ],
  REPRESENTANTE: [
    ...PERMISOS_BASE,
    'patient:read:represented',
    'appointment:read:represented',
    'report:read:represented',
    'identity:request',
  ],
  AGENTE_ADMISION: [
    ...PERMISOS_BASE,
    'patient:manage',
    'appointment:manage',
    'representation:approve',
    'patient:register',
    'identity:verify',
  ],
  LABORATORIO: [...PERMISOS_BASE, 'patient:read:assigned', 'lab_result:write'],
  IMAGENES: [...PERMISOS_BASE, 'patient:read:assigned', 'imaging_study:write'],
  VALIDADOR: [...PERMISOS_BASE, 'patient:read:assigned', 'report:read:assigned', 'report:validate'],
  MEDICO: [
    ...PERMISOS_BASE,
    'patient:read:assigned',
    'report:read:assigned',
    'report:validate',
    'report:sign',
  ],
  ADMINISTRADOR: [
    ...PERMISOS_BASE,
    'session:revoke:any',
    'user:manage',
    'role:assign',
    'audit:scope:manage',
  ],
  AUDITOR: [...PERMISOS_BASE, 'audit:read:scoped'],
};

export function permisosParaRoles(roles: readonly string[]): string[] {
  const result = new Set<string>();
  for (const rol of roles) {
    if ((BASE_SESION as readonly string[]).includes(rol)) {
      for (const permiso of MATRIZ_PERMISOS[rol as RolCode]) {
        result.add(permiso);
      }
    }
  }
  return [...result].sort();
}

export function tienePermiso(roles: readonly string[], permiso: string): boolean {
  return permisosParaRoles(roles).includes(permiso);
}

export function esRolConocido(rol: string): rol is RolCode {
  return (BASE_SESION as readonly string[]).includes(rol);
}
