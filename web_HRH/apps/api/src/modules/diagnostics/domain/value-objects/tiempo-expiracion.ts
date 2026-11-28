export class TiempoExpiracion {
  public static readonly TTL_MAXIMO_SEGUNDOS = 900; // 15 minutos exactos

  private readonly segundos: number;

  constructor(segundos: number = TiempoExpiracion.TTL_MAXIMO_SEGUNDOS) {
    if (!Number.isInteger(segundos) || segundos <= 0) {
      throw new Error('El tiempo de expiración debe ser un entero positivo en segundos.');
    }
    if (segundos > TiempoExpiracion.TTL_MAXIMO_SEGUNDOS) {
      throw new Error(
        `El tiempo de expiración no puede superar el límite institucional de ${TiempoExpiracion.TTL_MAXIMO_SEGUNDOS} segundos (15 minutos).`,
      );
    }
    this.segundos = segundos;
  }

  get valorEnSegundos(): number {
    return this.segundos;
  }
}
