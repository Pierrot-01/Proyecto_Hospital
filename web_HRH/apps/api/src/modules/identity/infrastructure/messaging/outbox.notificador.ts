import { Inject, Injectable } from '@nestjs/common';
import type { Notificador } from '../../application/ports/notificador.port';
import type { OutboxRepository } from '../../application/ports/outbox.repository';
import { OUTBOX_REPOSITORY } from '../../application/ports/tokens';

@Injectable()
export class OutboxNotificador implements Notificador {
  constructor(@Inject(OUTBOX_REPOSITORY) private readonly outbox: OutboxRepository) {}

  async encolarRecuperacionPassword(input: {
    usuarioId: string;
    email: string;
    token: string;
    expiraEn: Date;
  }): Promise<void> {
    await this.outbox.enqueue('PASSWORD_RESET_REQUESTED', {
      usuario_id: input.usuarioId,
      email: input.email,
      token: input.token,
      expira_en: input.expiraEn.toISOString(),
    });
  }

  async encolarAlertaSeguridad(input: {
    usuarioId: string;
    email: string | null;
    tipo: string;
    detalle: string;
  }): Promise<void> {
    await this.outbox.enqueue('SECURITY_ALERT', {
      usuario_id: input.usuarioId,
      email: input.email,
      tipo: input.tipo,
      detalle: input.detalle,
    });
  }
}
