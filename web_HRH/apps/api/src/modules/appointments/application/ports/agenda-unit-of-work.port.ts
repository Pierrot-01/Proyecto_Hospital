import type { DisponibilidadRepository } from './disponibilidad.repository';
import type { CitaRepository } from './cita.repository';
import type { OutboxRepository } from '../../../identity/application/ports/outbox.repository';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';

export interface AgendaTransaction {
  disponibilidad: DisponibilidadRepository;
  citas: CitaRepository;
  outbox: Pick<OutboxRepository, 'enqueue'>;
  auditoria: AuditoriaServicePort;
}

export interface AgendaUnitOfWork {
  execute<T>(doctorId: string, operation: (tx: AgendaTransaction) => Promise<T>): Promise<T>;
}
