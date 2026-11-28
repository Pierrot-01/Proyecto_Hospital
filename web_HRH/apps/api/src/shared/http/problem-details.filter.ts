import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppException, ERRORES, type ProblemDetailsPayload } from './app.exception';

type RequestConId = FastifyRequest;

function requestIdDe(request: RequestConId | undefined): string {
  if (!request) return '00000000-0000-4000-8000-000000000000';
  if (typeof request.id === 'string' && request.id.length > 0) {
    return request.id;
  }
  const headers = (request as unknown as { headers?: Record<string, string | string[]> })?.headers;
  const reqHeader = headers?.['x-request-id'];
  if (typeof reqHeader === 'string' && reqHeader.length > 0) {
    return reqHeader;
  }
  return '00000000-0000-4000-8000-000000000000';
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<RequestConId>();
    const requestId = requestIdDe(request);
    const instance = request?.url ?? '/';

    let problem: ProblemDetailsPayload;

    if (exception instanceof AppException) {
      problem = exception.toProblem(requestId, instance);
    } else if (
      typeof exception === 'object' &&
      exception !== null &&
      ((exception as { statusCode?: unknown }).statusCode === HttpStatus.TOO_MANY_REQUESTS ||
        (exception as { status?: unknown }).status === HttpStatus.TOO_MANY_REQUESTS) &&
      ((exception as { code?: unknown }).code === ERRORES.RATE_LIMITED ||
        (exception as { code?: unknown }).code === 'FST_ERR_RATE_LIMIT')
    ) {
      problem = {
        type: 'https://hhrh.local/problems/rate-limited',
        title: 'Too Many Requests',
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERRORES.RATE_LIMITED,
        detail: 'Demasiadas solicitudes. Intente nuevamente más tarde.',
        instance,
        requestId,
      };
    } else if (
      exception instanceof ZodError ||
      (typeof exception === 'object' &&
        exception !== null &&
        (exception as { name?: string }).name === 'ZodError')
    ) {
      const issues = (exception as ZodError).issues ?? [];
      problem = {
        type: 'https://hhrh.local/problems/validation-error',
        title: 'Unprocessable Entity',
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: ERRORES.VALIDATION_ERROR,
        detail: 'La solicitud contiene datos inválidos.',
        instance,
        requestId,
        errors: issues.map((issue) => ({
          field: issue.path.join('.') || '_',
          message: issue.message,
        })),
      };
    } else if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const respuesta = exception.getResponse();
      const codigo =
        typeof respuesta === 'object' && respuesta !== null && 'code' in respuesta
          ? String(respuesta.code)
          : this.codigoPorEstado(status);
      problem = {
        type: `https://hhrh.local/problems/${codigo.toLowerCase().replaceAll('_', '-')}`,
        title: HttpStatus[status] ?? 'Error',
        status,
        code: codigo,
        detail: this.detalleGenerico(status),
        instance,
        requestId,
      };
    } else {
      this.logger.error(
        `Error no controlado en ${request.method} ${request.url} [request_id=${requestId}]`,
        exception instanceof Error ? exception.stack : String(exception),
      );
      problem = {
        type: 'https://hhrh.local/problems/internal-error',
        title: 'Internal Server Error',
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: ERRORES.INTERNAL_ERROR,
        detail: 'Ocurrió un error interno. Intente nuevamente más tarde.',
        instance,
        requestId,
      };
    }

    const resp = response as unknown as {
      status?: (code: number) => {
        header: (name: string, value: string) => {
          send: (payload: unknown) => unknown;
        };
      };
      setHeader?: (name: string, value: string) => void;
      statusCode?: number;
      end?: (data: string) => void;
    };

    if (typeof resp?.status === 'function') {
      void resp
        .status(problem.status)
        .header('content-type', 'application/problem+json; charset=utf-8')
        .send(problem);
    } else if (typeof resp?.setHeader === 'function' && typeof resp?.end === 'function') {
      resp.statusCode = problem.status;
      resp.setHeader('content-type', 'application/problem+json; charset=utf-8');
      resp.end(JSON.stringify(problem));
    }
  }

  private codigoPorEstado(status: number): string {
    switch (status) {
      case 401:
        return ERRORES.UNAUTHENTICATED;
      case 403:
        return ERRORES.FORBIDDEN_SCOPE;
      case 404:
        return ERRORES.NOT_FOUND;
      case 409:
        return ERRORES.CONFLICT;
      case 429:
        return ERRORES.RATE_LIMITED;
      case 400:
        return ERRORES.VALIDATION_ERROR;
      default:
        return ERRORES.INTERNAL_ERROR;
    }
  }

  private detalleGenerico(status: number): string {
    switch (status) {
      case 400:
        return 'La solicitud contiene datos inválidos.';
      case 401:
        return 'Credenciales inválidas o sesión expirada.';
      case 403:
        return 'No tiene permisos para realizar esta operación.';
      case 404:
        return 'El recurso solicitado no existe.';
      case 409:
        return 'La operación entra en conflicto con el estado actual.';
      case 429:
        return 'Demasiadas solicitudes. Intente nuevamente más tarde.';
      default:
        return 'Ocurrió un error al procesar la solicitud.';
    }
  }
}
