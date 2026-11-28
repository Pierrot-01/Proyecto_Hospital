import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type { OutboxRepository } from '../../../identity/application/ports/outbox.repository';
import type { DiagnosticsRepository } from './diagnostics.repository';
import type { StorageCleanupRepository } from './storage-cleanup.repository';

export const DIAGNOSTICS_UNIT_OF_WORK = 'DiagnosticsUnitOfWork';

export interface DiagnosticsTransaction {
  diagnostics: DiagnosticsRepository;
  outbox: Pick<OutboxRepository, 'enqueue'>;
  auditoria: AuditoriaServicePort;
  storageCleanup?: Pick<StorageCleanupRepository, 'registerCandidates'>;
}

export interface DiagnosticsUnitOfWork {
  execute<T>(resultId: string, operation: (tx: DiagnosticsTransaction) => Promise<T>): Promise<T>;
}
