import { SetMetadata } from '@nestjs/common';

export const PUBLIC_KEY = 'hhrh:public';
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(PUBLIC_KEY, true);
