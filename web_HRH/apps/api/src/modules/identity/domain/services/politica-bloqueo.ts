import type { Usuario } from '../entities/usuario';

export const MAX_INTENTOS_FALLIDOS = 5;
export const VENTANA_INTENTOS_MINUTOS = 15;
export const DURACION_BLOQUEO_MINUTOS = 15;

export class PoliticaBloqueo {
  constructor(
    private readonly maxIntentos: number = MAX_INTENTOS_FALLIDOS,
    private readonly ventanaMinutos: number = VENTANA_INTENTOS_MINUTOS,
    private readonly duracionBloqueoMinutos: number = DURACION_BLOQUEO_MINUTOS,
  ) {}

  registrarFallo(usuario: Usuario, ahora: Date): Usuario {
    const inicioVentana = new Date(ahora.getTime() - this.ventanaMinutos * 60 * 1000);
    const base = this.ventanaExpirada(usuario, inicioVentana)
      ? usuario.reiniciarIntentos(ahora)
      : usuario;
    return base.conIntentoFallido(ahora, this.maxIntentos, this.duracionBloqueoMinutos);
  }

  private ventanaExpirada(usuario: Usuario, inicioVentana: Date): boolean {
    const ultimoFallo = usuario.ultimoFalloEn;
    if (!ultimoFallo) return false;
    return ultimoFallo.getTime() < inicioVentana.getTime();
  }
}
