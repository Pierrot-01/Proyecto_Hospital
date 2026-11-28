import { SetMetadata } from '@nestjs/common';
import type { RolCode } from '../../domain/entities/rol';

export const ROLES_KEY = 'hhrh:roles';
export const Roles = (...roles: RolCode[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
