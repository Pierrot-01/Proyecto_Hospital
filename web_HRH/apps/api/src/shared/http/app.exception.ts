import { HttpException, HttpStatus } from '@nestjs/common';

export interface ProblemDetailsPayload {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  instance?: string;
  requestId?: string;
  errors?: Array<{ field: string; message: string }>;
}

/**
 * Excepción de aplicación con un código estable y un detalle genérico.
 * Nunca debe transportar trazas, SQL ni datos sensibles.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: string,
    status: number,
    readonly detallePublico: string,
    readonly errores?: Array<{ field: string; message: string }>,
  ) {
    super({ code, detail: detallePublico, errors: errores }, status);
    this.message = detallePublico;
  }

  get problemType(): string {
    return `https://hhrh.local/problems/${this.code.toLowerCase().replaceAll('_', '-')}`;
  }

  get problemTitle(): string {
    return HttpStatus[this.getStatus()] ?? 'Error';
  }

  toProblem(requestId: string, instance?: string): ProblemDetailsPayload {
    return {
      type: this.problemType,
      title: this.problemTitle,
      status: this.getStatus(),
      code: this.code,
      detail: this.detallePublico,
      ...(instance ? { instance } : {}),
      requestId,
      ...(this.errores ? { errors: this.errores } : {}),
    };
  }
}

export const ERRORES = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN_SCOPE: 'FORBIDDEN_SCOPE',
  CSRF_INVALID: 'CSRF_INVALID',
  RATE_LIMITED: 'RATE_LIMITED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RESET_TOKEN_INVALID: 'RESET_TOKEN_INVALID',
  PASSWORD_POLICY: 'PASSWORD_POLICY',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  STORAGE_UNAVAILABLE: 'STORAGE_UNAVAILABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
  TEMP_PASSWORD_EXPIRED: 'TEMP_PASSWORD_EXPIRED',
  IDENTITY_NOT_VERIFIED: 'IDENTITY_NOT_VERIFIED',
} as const;
