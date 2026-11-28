import { SetMetadata } from '@nestjs/common';

export const PERMISSION_KEY = 'hhrh:permission';
export const RequirePermission = (permission: string): MethodDecorator =>
  SetMetadata(PERMISSION_KEY, permission);
