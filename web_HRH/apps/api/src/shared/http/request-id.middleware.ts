import { randomUUID } from 'node:crypto';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

type RequestConId = FastifyRequest & { id?: string };

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: RequestConId, res: FastifyReply, next: (error?: Error) => void): void {
    const recibido = req.headers['x-request-id'];
    const id =
      typeof recibido === 'string' && recibido.length > 0 && recibido.length <= 128
        ? recibido
        : randomUUID();
    req.id = id;
    const respuesta = res as unknown as {
      header?: (name: string, value: string) => void;
      setHeader?: (name: string, value: string) => void;
    };
    if (typeof respuesta.header === 'function') {
      respuesta.header('x-request-id', id);
    } else if (typeof respuesta.setHeader === 'function') {
      respuesta.setHeader('x-request-id', id);
    }
    next();
  }
}
