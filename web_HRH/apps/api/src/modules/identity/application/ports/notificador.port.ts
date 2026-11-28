export interface Notificador {
  encolarRecuperacionPassword(input: {
    usuarioId: string;
    email: string;
    token: string;
    expiraEn: Date;
  }): Promise<void>;
  encolarAlertaSeguridad(input: {
    usuarioId: string;
    email: string | null;
    tipo: string;
    detalle: string;
  }): Promise<void>;
}
