import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { EventoAuditoria as EventoAuditoriaEntidad } from '../../domain/entities/evento-auditoria';
import { CadenaAuditoria } from '../../domain/services/cadena-auditoria';
import { EventoAuditoria } from '../../domain/entities/evento-auditoria';
import type {
  AuditoriaRepository,
  FiltroAuditoria,
} from '../../application/ports/auditoria.repository';
import type {
  AuditoriaServicePort,
  EntradaEventoAuditoria,
} from '../../application/ports/auditoria.service.port';
import type { Reloj } from '../../application/ports/reloj.port';
import { AUDITORIA_REPOSITORY, RELOJ } from '../../application/ports/tokens';
import { ConflictoCadenaAuditoria } from '../persistence/auditoria.drizzle-repository';

export type { EntradaEventoAuditoria };

@Injectable()
export class AuditService implements AuditoriaServicePort {
  private readonly cadena = new CadenaAuditoria();

  constructor(
    @Inject(AUDITORIA_REPOSITORY) private readonly repositorio: AuditoriaRepository,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async append(entrada: EntradaEventoAuditoria): Promise<void> {
    const maxIntentos = 12;
    for (let intento = 0; intento < maxIntentos; intento += 1) {
      const ocurridoEn = this.reloj.ahora();
      const metadata = entrada.metadata ?? {};
      const prevHash = await this.repositorio.lastHash();
      const hash = this.cadena.calcularHash(
        {
          tipoEvento: entrada.tipoEvento,
          actorUsuarioId: entrada.actorUsuarioId,
          actorRoles: [...entrada.actorRoles],
          accion: entrada.accion,
          recursoTipo: entrada.recursoTipo,
          recursoId: entrada.recursoId,
          resultado: entrada.resultado,
          ipOrigen: entrada.ipOrigen,
          ocurridoEn,
          metadata,
        },
        prevHash,
      );

      const evento = new EventoAuditoria({
        id: randomUUID(),
        secuencia: 0,
        tipoEvento: entrada.tipoEvento,
        actorUsuarioId: entrada.actorUsuarioId,
        actorRoles: [...entrada.actorRoles],
        accion: entrada.accion,
        recursoTipo: entrada.recursoTipo,
        recursoId: entrada.recursoId,
        resultado: entrada.resultado,
        ipOrigen: entrada.ipOrigen,
        userAgent: entrada.userAgent ? entrada.userAgent.slice(0, 400) : null,
        ocurridoEn,
        metadata,
        prevHash,
        hash,
      });

      try {
        await this.repositorio.append(evento);
        return;
      } catch (error) {
        if (error instanceof ConflictoCadenaAuditoria && intento < maxIntentos - 1) {
          await new Promise((resolve) => setTimeout(resolve, (intento + 1) * 3));
          continue;
        }
        throw error;
      }
    }
  }

  async query(
    filtro: FiltroAuditoria,
  ): Promise<{ items: EventoAuditoriaEntidad[]; total: number }> {
    return this.repositorio.findVisible(filtro);
  }
}
