import { describe, expect, it } from 'vitest';
import {
  MATRIZ_PERMISOS,
  esRolConocido,
  permisosParaRoles,
  tienePermiso,
} from '../../../src/modules/identity/domain/services/matriz-permisos';
import type { RolCode } from '../../../src/modules/identity/domain/entities/rol';

describe('MatrizPermisos (RBAC)', () => {
  const ROLES_ESPERADOS: readonly RolCode[] = [
    'PACIENTE',
    'REPRESENTANTE',
    'AGENTE_ADMISION',
    'LABORATORIO',
    'IMAGENES',
    'VALIDADOR',
    'MEDICO',
    'ADMINISTRADOR',
    'AUDITOR',
  ];

  it('define exactamente los 9 roles hospitalarios aprobados', () => {
    const rolesEnMatriz = Object.keys(MATRIZ_PERMISOS).sort();
    const esperados = [...ROLES_ESPERADOS].sort();

    expect(rolesEnMatriz).toEqual(esperados);
    expect(rolesEnMatriz).toHaveLength(9);
  });

  it('reconoce los 9 roles como conocidos y rechaza roles inexistentes', () => {
    for (const rol of ROLES_ESPERADOS) {
      expect(esRolConocido(rol)).toBe(true);
    }

    expect(esRolConocido('SUPERUSER')).toBe(false);
    expect(esRolConocido('HACKER')).toBe(false);
    expect(esRolConocido('')).toBe(false);
  });

  it('garantiza que todos los roles cuentan con los permisos base de sesión', () => {
    const permisosBase = [
      'session:create',
      'session:read:self',
      'session:revoke:self',
      'password:change:self',
    ];

    for (const rol of ROLES_ESPERADOS) {
      const permisos = MATRIZ_PERMISOS[rol];
      for (const base of permisosBase) {
        expect(permisos).toContain(base);
      }
    }
  });

  it('garantiza el principio de mínimo privilegio para el rol PACIENTE', () => {
    expect(tienePermiso(['PACIENTE'], 'patient:read:self')).toBe(true);
    expect(tienePermiso(['PACIENTE'], 'appointment:read:self')).toBe(true);
    expect(tienePermiso(['PACIENTE'], 'report:read:self')).toBe(true);

    // Prohibiciones estrictas
    expect(tienePermiso(['PACIENTE'], 'patient:manage')).toBe(false);
    expect(tienePermiso(['PACIENTE'], 'appointment:manage')).toBe(false);
    expect(tienePermiso(['PACIENTE'], 'user:manage')).toBe(false);
    expect(tienePermiso(['PACIENTE'], 'report:sign')).toBe(false);
  });

  it('garantiza la protección de privacidad: ADMINISTRADOR no accede a fichas clínicas (Ley N° 29733)', () => {
    expect(tienePermiso(['ADMINISTRADOR'], 'user:manage')).toBe(true);
    expect(tienePermiso(['ADMINISTRADOR'], 'role:assign')).toBe(true);
    expect(tienePermiso(['ADMINISTRADOR'], 'session:revoke:any')).toBe(true);

    // Prohibición médica
    expect(tienePermiso(['ADMINISTRADOR'], 'patient:read:self')).toBe(false);
    expect(tienePermiso(['ADMINISTRADOR'], 'report:read:self')).toBe(false);
    expect(tienePermiso(['ADMINISTRADOR'], 'report:read:assigned')).toBe(false);
    expect(tienePermiso(['ADMINISTRADOR'], 'report:sign')).toBe(false);
  });

  it('garantiza que solo MEDICO y VALIDADOR puedan validar informes clínicos', () => {
    expect(tienePermiso(['MEDICO'], 'report:validate')).toBe(true);
    expect(tienePermiso(['MEDICO'], 'report:sign')).toBe(true);
    expect(tienePermiso(['VALIDADOR'], 'report:validate')).toBe(true);
    expect(tienePermiso(['VALIDADOR'], 'report:sign')).toBe(false); // Validador valida pero no firma en consultorio

    expect(tienePermiso(['AGENTE_ADMISION'], 'report:validate')).toBe(false);
    expect(tienePermiso(['LABORATORIO'], 'report:validate')).toBe(false);
  });

  it('combina correctamente permisos sin duplicados cuando un usuario tiene múltiples roles', () => {
    const permisosCombinados = permisosParaRoles(['LABORATORIO', 'PACIENTE']);

    expect(permisosCombinados).toContain('lab_result:write');
    expect(permisosCombinados).toContain('patient:read:self');
    expect(permisosCombinados).toContain('session:create');

    const tieneDuplicados =
      new Set(permisosCombinados).size !== permisosCombinados.length;
    expect(tieneDuplicados).toBe(false);
  });

  it('deniega por defecto cualquier permiso ante lista de roles vacía o desconocida', () => {
    expect(tienePermiso([], 'session:create')).toBe(false);
    expect(tienePermiso(['ROL_FANTASMA'], 'session:create')).toBe(false);
    expect(tienePermiso(['PACIENTE'], 'permiso:no:existente')).toBe(false);
  });
});
