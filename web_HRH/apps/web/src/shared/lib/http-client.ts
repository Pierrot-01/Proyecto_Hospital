import type { ProblemDetails } from '@hhrh/contracts';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly problem?: ProblemDetails,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get fieldErrors(): Array<{ field: string; message: string }> {
    return this.problem?.errors ?? [];
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  csrf?: boolean;
  skipSessionEvent?: boolean;
}

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers = new Headers({ Accept: 'application/json' });

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.body instanceof FormData) {
      body = options.body;
    } else {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(options.body);
    }
  }

  const requiereCsrf = options.csrf ?? !METODOS_SEGUROS.has(method);
  if (requiereCsrf && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  let response: Response;
  const init: RequestInit = {
    method,
    headers,
    credentials: 'include',
  };
  if (body !== undefined) init.body = body;
  if (options.signal !== undefined) init.signal = options.signal;

  try {
    response = await fetch(`${BASE_URL}${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'No se pudo contactar el servidor.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const esJson = contentType.includes('json');

  if (!response.ok) {
    let problem: ProblemDetails | undefined;
    if (esJson) {
      try {
        problem = (await response.json()) as ProblemDetails;
      } catch {
        problem = undefined;
      }
    }
    const code = problem?.code ?? `HTTP_${response.status}`;
    const mensaje =
      problem?.detail ?? problem?.title ?? 'Ocurrió un error al procesar la solicitud.';

    if (
      response.status === 401 &&
      code === 'UNAUTHENTICATED' &&
      options.skipSessionEvent !== true
    ) {
      window.dispatchEvent(new CustomEvent('hhrh:session-expired'));
    }

    throw new ApiError(response.status, code, mensaje, problem);
  }

  if (!esJson) return undefined as T;
  return (await response.json()) as T;
}
