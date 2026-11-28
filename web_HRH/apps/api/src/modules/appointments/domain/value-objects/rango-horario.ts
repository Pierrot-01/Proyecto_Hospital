export class RangoHorario {
  readonly horaInicioMinutos: number;
  readonly horaFinMinutos: number;
  readonly duracionCupoMinutos: number;

  constructor(
    readonly horaInicio: string,
    readonly horaFin: string,
    duracionCupoMinutos = 20,
  ) {
    this.horaInicioMinutos = RangoHorario.convertirAMinutos(horaInicio);
    this.horaFinMinutos = RangoHorario.convertirAMinutos(horaFin);
    this.duracionCupoMinutos = duracionCupoMinutos;

    if (this.horaInicioMinutos >= this.horaFinMinutos) {
      throw new Error('La hora de inicio debe ser estrictamente menor que la hora de fin.');
    }

    if (this.duracionCupoMinutos <= 0) {
      throw new Error('La duración de cada cupo debe ser mayor a cero.');
    }

    const duracionTotal = this.horaFinMinutos - this.horaInicioMinutos;
    if (duracionTotal % this.duracionCupoMinutos !== 0) {
      throw new Error(
        `El rango horario (${duracionTotal} min) debe ser divisible exactamente por la duración del cupo (${this.duracionCupoMinutos} min).`,
      );
    }
  }

  public static convertirAMinutos(hora: string): number {
    const partes = hora.split(':').map(Number);
    const h = partes[0];
    const m = partes[1];
    if (h === undefined || m === undefined || isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      throw new Error(`Formato de hora inválido: "${hora}". Se espera "HH:mm".`);
    }
    return h * 60 + m;
  }

  public solapaCon(otro: RangoHorario): boolean {
    return Math.max(this.horaInicioMinutos, otro.horaInicioMinutos) <
      Math.min(this.horaFinMinutos, otro.horaFinMinutos);
  }
}
