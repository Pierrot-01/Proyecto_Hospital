import { Inject, Injectable } from '@nestjs/common';
import {
  STORAGE_CLEANUP_REPOSITORY,
  type StorageCleanupRepository,
} from '../ports/storage-cleanup.repository';
import type { StoragePort } from '../ports/storage.port';

export interface HistoricalUntrackedObject {
  key: string;
  sizeBytes: number;
  lastModified: string;
  recommendation: 'REVISION_MANUAL_SIN_BORRADO_AUTOMATICO';
}

export interface HistoricalStorageDiagnosticReport {
  prefix: string;
  scannedCount: number;
  truncated: boolean;
  referencedCount: number;
  trackedCandidateCount: number;
  historicalUntracked: HistoricalUntrackedObject[];
}

/**
 * Diagnóstico estrictamente de solo lectura para objetos históricos en MinIO.
 * Distingue objetos vigentes referenciados, candidatos registrados en storage_cleanup_candidates
 * y objetos históricos sin trazabilidad previa. JAMÁS elimina objetos automáticamente.
 */
@Injectable()
export class DiagnosticarObjetosHistoricosMinioUseCase {
  constructor(
    @Inject(STORAGE_CLEANUP_REPOSITORY)
    private readonly cleanupRepo: StorageCleanupRepository,
    @Inject('StoragePort')
    private readonly storage: StoragePort,
  ) {}

  async ejecutar(opciones?: {
    prefix?: string;
    maxObjects?: number;
  }): Promise<HistoricalStorageDiagnosticReport> {
    const prefix = opciones?.prefix ?? '';
    const maxObjects = Math.max(1, Math.min(opciones?.maxObjects ?? 500, 5_000));

    if (typeof this.storage.listObjects !== 'function') {
      return {
        prefix,
        scannedCount: 0,
        truncated: false,
        referencedCount: 0,
        trackedCandidateCount: 0,
        historicalUntracked: [],
      };
    }

    const { items, truncated } = await this.storage.listObjects(prefix, maxObjects);
    const keys = items.map((i) => i.key);
    const referenced = await this.cleanupRepo.findReferencedObjectKeys(keys);
    const tracked = await this.cleanupRepo.findTrackedObjectKeys(keys);

    let referencedCount = 0;
    let trackedCandidateCount = 0;
    const historicalUntracked: HistoricalUntrackedObject[] = [];

    for (const item of items) {
      if (referenced.has(item.key)) {
        referencedCount++;
        continue;
      }
      if (tracked.has(item.key)) {
        trackedCandidateCount++;
        continue;
      }
      historicalUntracked.push({
        key: item.key,
        sizeBytes: item.sizeBytes,
        lastModified: item.lastModified.toISOString(),
        recommendation: 'REVISION_MANUAL_SIN_BORRADO_AUTOMATICO',
      });
    }

    return {
      prefix,
      scannedCount: items.length,
      truncated,
      referencedCount,
      trackedCandidateCount,
      historicalUntracked,
    };
  }
}
