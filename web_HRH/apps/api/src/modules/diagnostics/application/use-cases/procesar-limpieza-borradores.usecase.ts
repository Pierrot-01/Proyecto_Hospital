import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  STORAGE_CLEANUP_REPOSITORY,
  type StorageCleanupRepository,
} from '../ports/storage-cleanup.repository';
import type { StoragePort } from '../ports/storage.port';

export interface CleanupBatchSummary {
  claimed: number;
  deleted: number;
  alreadyAbsent: number;
  skippedReferenced: number;
  rejectedBucket: number;
  leaseLost: number;
  rescheduled: number;
  failed: number;
}

@Injectable()
export class ProcesarLimpiezaBorradoresUseCase implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProcesarLimpiezaBorradoresUseCase.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(STORAGE_CLEANUP_REPOSITORY)
    private readonly cleanupRepo: StorageCleanupRepository,
    @Inject('StoragePort')
    private readonly storage: StoragePort,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    this.timer = setInterval(() => {
      if (this.running) return;
      this.running = true;
      void this.procesarLote()
        .catch((err: unknown) => {
          this.logger.warn(
            `[storage-cleanup] Error en ciclo periódico de limpieza: ${err instanceof Error ? err.message : String(err)}`,
          );
        })
        .finally(() => {
          this.running = false;
        });
    }, 60_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async procesarLote(opciones?: {
    limit?: number;
    leaseSeconds?: number;
  }): Promise<CleanupBatchSummary> {
    const limit = Math.max(1, Math.min(opciones?.limit ?? 20, 100));
    const leaseSeconds = Math.max(10, Math.min(opciones?.leaseSeconds ?? 300, 3600));

    const summary: CleanupBatchSummary = {
      claimed: 0,
      deleted: 0,
      alreadyAbsent: 0,
      skippedReferenced: 0,
      rejectedBucket: 0,
      leaseLost: 0,
      rescheduled: 0,
      failed: 0,
    };

    const configuredBucket = this.storage.getConfiguredBucket?.();
    const batch = await this.cleanupRepo.claimBatch(limit, leaseSeconds);
    summary.claimed = batch.length;

    for (const candidate of batch) {
      if (!candidate.claimToken) {
        summary.leaseLost++;
        continue;
      }

      // 1. Validación estricta de bucket antes de tocar MinIO
      if (configuredBucket && candidate.bucket !== configuredBucket) {
        const msg = `Bucket de candidato (${candidate.bucket}) no coincide con el bucket configurado (${configuredBucket}); rechazado sin eliminar objeto.`;
        this.logger.warn(`[storage-cleanup] ${msg} (key=${candidate.objectKey})`);
        const updated = await this.cleanupRepo.markRejectedBucket(
          candidate.id,
          candidate.claimToken,
          msg,
        );
        if (updated) {
          summary.rejectedBucket++;
          summary.failed++;
        } else {
          summary.leaseLost++;
        }
        continue;
      }

      // 2. Verificación atómica + borrado en MinIO bajo los candados consultivos y propiedad de lease
      let guardResult;
      try {
        guardResult = await this.cleanupRepo.verifyUnreferencedAndRun(candidate, () =>
          typeof this.storage.deleteFileIfPresent === 'function'
            ? this.storage.deleteFileIfPresent(candidate.objectKey, candidate.bucket)
            : this.storage.deleteFile(candidate.objectKey).then(() => 'DELETED' as const),
        );
      } catch (dbErr) {
        const msg = dbErr instanceof Error ? dbErr.message : String(dbErr);
        this.logger.warn(
          `[storage-cleanup] No se pudo verificar referencias en PostgreSQL para ${candidate.objectKey}; se conserva el objeto y se reprograma: ${msg}`,
        );
        const estado = await this.reprogramarSeguro(
          candidate.id,
          candidate.claimToken,
          candidate.attempts,
          candidate.maxAttempts,
          `Error al verificar referencias en PostgreSQL: ${msg}`,
        );
        if (estado === 'LEASE_LOST') summary.leaseLost++;
        else if (estado === 'FAILED') summary.failed++;
        else summary.rescheduled++;
        continue;
      }

      if (guardResult.outcome === 'LEASE_LOST') {
        summary.leaseLost++;
      } else if (guardResult.outcome === 'SKIPPED_REFERENCED') {
        summary.skippedReferenced++;
      } else if (guardResult.outcome === 'DELETED') {
        summary.deleted++;
      } else if (guardResult.outcome === 'ALREADY_ABSENT') {
        summary.alreadyAbsent++;
      } else if (guardResult.outcome === 'STORAGE_ERROR') {
        const storageErr = guardResult.error;
        const msg = storageErr instanceof Error ? storageErr.message : String(storageErr);
        this.logger.warn(
          `[storage-cleanup] Falló eliminación en MinIO para ${candidate.objectKey} (intento ${candidate.attempts}/${candidate.maxAttempts}); se conserva y reprograma: ${msg}`,
        );
        const estado = await this.reprogramarSeguro(
          candidate.id,
          candidate.claimToken,
          candidate.attempts,
          candidate.maxAttempts,
          `Error en MinIO: ${msg}`,
        );
        if (estado === 'LEASE_LOST') summary.leaseLost++;
        else if (estado === 'FAILED') summary.failed++;
        else summary.rescheduled++;
      }
    }

    return summary;
  }

  private async reprogramarSeguro(
    id: string,
    claimToken: string,
    attempts: number,
    maxAttempts: number,
    errorMessage: string,
  ): Promise<'PENDING' | 'FAILED' | 'LEASE_LOST'> {
    const backoffSeconds = Math.min(60 * Math.pow(2, Math.max(0, attempts - 1)), 3600);
    const nextAttemptAt = new Date(Date.now() + backoffSeconds * 1000);
    try {
      return await this.cleanupRepo.markFailedOrReschedule(
        id,
        claimToken,
        attempts,
        maxAttempts,
        errorMessage,
        nextAttemptAt,
      );
    } catch (err) {
      this.logger.warn(
        `[storage-cleanup] No se pudo reprogramar candidato ${id}; quedará disponible al vencer su lease: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 'PENDING';
    }
  }
}
