export const SESSION_IDLE_TTL_MS = 15 * 60 * 1000;
export const SESSION_ABSOLUTE_TTL_MS = 8 * 60 * 60 * 1000;

export class PoliticaSesion {
  constructor(
    private readonly idleTtlMs: number = SESSION_IDLE_TTL_MS,
    private readonly absoluteTtlMs: number = SESSION_ABSOLUTE_TTL_MS,
  ) {
    if (idleTtlMs <= 0 || absoluteTtlMs <= 0 || idleTtlMs > absoluteTtlMs) {
      throw new Error('Política de sesión inválida.');
    }
  }

  get idleMs(): number {
    return this.idleTtlMs;
  }

  get absoluteMs(): number {
    return this.absoluteTtlMs;
  }

  expiracionPorInactividad(ultimoUso: Date): Date {
    return new Date(ultimoUso.getTime() + this.idleTtlMs);
  }

  expiracionAbsoluta(inicio: Date): Date {
    return new Date(inicio.getTime() + this.absoluteTtlMs);
  }

  estaExpirada(inicio: Date, ultimoUso: Date, ahora: Date): boolean {
    return (
      ahora.getTime() >= this.expiracionAbsoluta(inicio).getTime() ||
      ahora.getTime() >= this.expiracionPorInactividad(ultimoUso).getTime()
    );
  }
}
