import { SetMetadata } from '@nestjs/common';
import type { AlcancePermiso } from '../../domain/entities/permiso';

export const OBJECT_SCOPE_KEY = 'hhrh:object-scope';

export interface ObjectScopeMetadata {
  scope: Extract<AlcancePermiso, 'SELF' | 'REPRESENTED' | 'ASSIGNED'>;
  param: string;
}

export const ObjectScope = (
  scope: ObjectScopeMetadata['scope'],
  param = 'patientId',
): MethodDecorator => SetMetadata(OBJECT_SCOPE_KEY, { scope, param } satisfies ObjectScopeMetadata);
