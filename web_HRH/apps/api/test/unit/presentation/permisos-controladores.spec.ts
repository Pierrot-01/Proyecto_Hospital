import 'reflect-metadata';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { RolCode } from '../../../src/modules/identity/domain/entities/rol';
import { permisosParaRoles } from '../../../src/modules/identity/domain/services/matriz-permisos';
import { PERMISSION_KEY } from '../../../src/modules/identity/presentation/decorators/require-permission.decorator';
import { RolesGuard } from '../../../src/modules/identity/presentation/guards/roles.guard';
import { AuditController } from '../../../src/modules/identity/presentation/controllers/audit.controller';
import { ImagingController } from '../../../src/modules/diagnostics/presentation/controllers/imaging.controller';
import { LaboratoryController } from '../../../src/modules/diagnostics/presentation/controllers/laboratory.controller';
import { ValidationController } from '../../../src/modules/diagnostics/presentation/controllers/validation.controller';

const TODOS: RolCode[] = [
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

const guard = new RolesGuard(new Reflector());

// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
function permite(controlador: Function, metodo: string, rol: RolCode): boolean {
  const handler = (controlador.prototype as Record<string, unknown>)[metodo];
  const context = {
    getHandler: () => handler,
    getClass: () => controlador,
    switchToHttp: () => ({
      getRequest: () => ({
        url: '/prueba',
        user: { id: 'u', sessionId: 's', roles: [rol], permissions: permisosParaRoles([rol]) },
      }),
    }),
  } as unknown as ExecutionContext;
  try {
    return guard.canActivate(context);
  } catch {
    return false;
  }
}

describe('Autorización por rol y permiso en controladores', () => {
  const casos = [
    { nombre: 'Laboratorio', controlador: LaboratoryController, metodo: 'cargarResultado', roles: ['LABORATORIO'], permiso: 'lab_result:write' },
    { nombre: 'Imágenes', controlador: ImagingController, metodo: 'cargarEstudio', roles: ['IMAGENES'], permiso: 'imaging_study:write' },
    { nombre: 'Validación', controlador: ValidationController, metodo: 'validar', roles: ['VALIDADOR', 'MEDICO'], permiso: 'report:validate' },
    { nombre: 'Auditoría', controlador: AuditController, metodo: 'listEvents', roles: ['AUDITOR'], permiso: 'audit:read:scoped' },
  ] as const;

  for (const caso of casos) {
    it(`${caso.nombre}: solo ${caso.roles.join(' y ')} pasan el guard`, () => {
      const permitidos = TODOS.filter((rol) => permite(caso.controlador, caso.metodo, rol));
      expect(permitidos).toEqual([...caso.roles]);
    });

    it(`${caso.nombre}: exige el permiso ${caso.permiso}`, () => {
      const handler = (caso.controlador.prototype as unknown as Record<string, () => unknown>)[caso.metodo];
      const permiso = new Reflector().getAllAndOverride<string | undefined>(PERMISSION_KEY, [
        handler!,
        caso.controlador,
      ]);
      expect(permiso).toBe(caso.permiso);
    });
  }
});
