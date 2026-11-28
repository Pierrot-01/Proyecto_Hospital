import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type {
  CandidateGuardResult,
  RegisterCleanupCandidateInput,
  ResolveCleanupKeyInput,
  StorageCleanupCandidate,
  StorageCleanupOrigin,
  StorageCleanupRepository,
  StorageCleanupStatus,
} from '../../application/ports/storage-cleanup.repository';

type DatabaseExecutor = Pick<Database, 'execute'>;
type DatabaseWithTx = DatabaseExecutor & Partial<Pick<Database, 'transaction'>>;

interface CleanupRow {
  id: string;
  bucket: string;
  object_key: string;
  result_id: string | null;
  origin: string;
  reason: string;
  status: string;
  attempts: number;
  max_attempts: number;
  next_attempt_at: Date | string;
  locked_until: Date | string | null;
  claim_token: string | null;
  last_error: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  processed_at: Date | string | null;
}

function mapRow(row: CleanupRow): StorageCleanupCandidate {
  return {
    id: row.id,
    bucket: row.bucket,
    objectKey: row.object_key,
    resultId: row.result_id,
    origin: row.origin as StorageCleanupOrigin,
    reason: row.reason,
    status: row.status as StorageCleanupStatus,
    attempts: Number(row.attempts),
    maxAttempts: Number(row.max_attempts),
    nextAttemptAt: new Date(row.next_attempt_at),
    lockedUntil: row.locked_until ? new Date(row.locked_until) : null,
    claimToken: row.claim_token,
    lastError: row.last_error,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    processedAt: row.processed_at ? new Date(row.processed_at) : null,
  };
}

@Injectable()
export class StorageCleanupDrizzleRepository implements StorageCleanupRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DatabaseWithTx) {}

  async registerCandidates(items: readonly RegisterCleanupCandidateInput[]): Promise<string[]> {
    const insertedIds: string[] = [];
    for (const item of items) {
      if (!item.objectKey.trim()) continue;
      const bucket = item.bucket ?? 'hospital-diagnostics';
      const maxAttempts = Math.max(1, item.maxAttempts ?? 10);
      const res = await this.db.execute(sql`
        INSERT INTO storage_cleanup_candidates (
          bucket,
          object_key,
          result_id,
          origin,
          reason,
          status,
          max_attempts
        )
        VALUES (
          ${bucket},
          ${item.objectKey},
          ${item.resultId ?? null}::uuid,
          ${item.origin},
          ${item.reason.slice(0, 255)},
          'PENDING',
          ${maxAttempts}
        )
        ON CONFLICT (bucket, object_key) WHERE status IN ('PENDING', 'PROCESSING')
        DO NOTHING
        RETURNING id
      `);
      const rows = (res as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
      if (rows[0]?.id) {
        insertedIds.push(rows[0].id);
      }
    }
    return insertedIds;
  }

  async claimBatch(limit: number, leaseSeconds: number): Promise<StorageCleanupCandidate[]> {
    const boundedLimit = Math.max(1, Math.min(limit, 100));
    const boundedLease = Math.max(10, Math.min(leaseSeconds, 3600));

    const runClaim = async (exec: DatabaseExecutor): Promise<StorageCleanupCandidate[]> => {
      const res = await exec.execute(sql`
        WITH claimed AS (
          SELECT id
          FROM storage_cleanup_candidates
          WHERE (status = 'PENDING' AND next_attempt_at <= now())
             OR (status = 'PROCESSING' AND locked_until IS NOT NULL AND locked_until <= now())
          ORDER BY next_attempt_at ASC, created_at ASC
          LIMIT ${boundedLimit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE storage_cleanup_candidates c
        SET status = 'PROCESSING',
            attempts = c.attempts + 1,
            locked_until = now() + (${boundedLease} * interval '1 second'),
            claim_token = gen_random_uuid(),
            updated_at = now()
        FROM claimed
        WHERE c.id = claimed.id
        RETURNING
          c.id,
          c.bucket,
          c.object_key,
          c.result_id,
          c.origin,
          c.reason,
          c.status,
          c.attempts,
          c.max_attempts,
          c.next_attempt_at,
          c.locked_until,
          c.claim_token,
          c.last_error,
          c.created_at,
          c.updated_at,
          c.processed_at
      `);
      const rows = (res as unknown as { rows?: CleanupRow[] }).rows ?? [];
      return rows.map(mapRow);
    };

    if (typeof this.db.transaction === 'function') {
      return this.db.transaction(async (tx) => runClaim(tx));
    }
    return runClaim(this.db);
  }

  async isObjectReferenced(objectKey: string, resultId?: string | null): Promise<boolean> {
    const check = async (exec: DatabaseExecutor): Promise<boolean> => {
      if (resultId) {
        await exec.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${resultId}, 0))`);
      }
      const res = await exec.execute(sql`
        SELECT (
          EXISTS (SELECT 1 FROM diagnostic_results WHERE report_file_key = ${objectKey})
          OR EXISTS (SELECT 1 FROM diagnostic_study_assets WHERE file_key = ${objectKey})
        ) AS referenced
      `);
      const rows = (res as unknown as { rows?: Array<{ referenced: boolean }> }).rows ?? [];
      return Boolean(rows[0]?.referenced);
    };

    if (typeof this.db.transaction === 'function') {
      return this.db.transaction(async (tx) => check(tx));
    }
    return check(this.db);
  }

  async verifyUnreferencedAndRun(
    candidate: Pick<StorageCleanupCandidate, 'id' | 'bucket' | 'objectKey' | 'resultId' | 'claimToken'>,
    onUnreferenced: () => Promise<'DELETED' | 'ALREADY_ABSENT'>,
  ): Promise<CandidateGuardResult> {
    if (!candidate.claimToken) {
      return { outcome: 'LEASE_LOST' };
    }

    const runGuarded = async (exec: DatabaseExecutor): Promise<CandidateGuardResult> => {
      // 1. Candados consultivos en orden determinista mientras se verifica y ejecuta el borrado en MinIO:
      //    impide que un commit concurrente sobre resultId o sobre la misma clave introduzca una referencia
      //    en la ventana entre la comprobación y el borrado (sin TOCTOU).
      const lockScopeKey = `${candidate.bucket}:${candidate.objectKey}`;
      await exec.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockScopeKey}, 17))`);
      if (candidate.resultId) {
        await exec.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${candidate.resultId}, 0))`,
        );
      }

      // 2. Comprobar propiedad vigente del lease (claim_token + locked_until > now())
      const leaseRes = await exec.execute(sql`
        SELECT id
        FROM storage_cleanup_candidates
        WHERE id = ${candidate.id}::uuid
          AND status = 'PROCESSING'
          AND claim_token = ${candidate.claimToken}::uuid
          AND (locked_until IS NULL OR locked_until > now())
        FOR UPDATE
      `);
      const leaseRows = (leaseRes as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
      if (leaseRows.length === 0) {
        return { outcome: 'LEASE_LOST' };
      }

      // 3. Comprobar referencias vigentes/publicadas dentro de la misma transacción bloqueada
      const refRes = await exec.execute(sql`
        SELECT (
          EXISTS (SELECT 1 FROM diagnostic_results WHERE report_file_key = ${candidate.objectKey})
          OR EXISTS (SELECT 1 FROM diagnostic_study_assets WHERE file_key = ${candidate.objectKey})
        ) AS referenced
      `);
      const refRows = (refRes as unknown as { rows?: Array<{ referenced: boolean }> }).rows ?? [];
      if (refRows[0]?.referenced) {
        const upd = await exec.execute(sql`
          UPDATE storage_cleanup_candidates
          SET status = 'SKIPPED_REFERENCED',
              locked_until = NULL,
              claim_token = NULL,
              processed_at = now(),
              updated_at = now(),
              last_error = 'Objeto aún referenciado en diagnostic_results o diagnostic_study_assets; conservado.'
          WHERE id = ${candidate.id}::uuid
            AND status = 'PROCESSING'
            AND claim_token = ${candidate.claimToken}::uuid
          RETURNING id
        `);
        const updatedRows = (upd as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
        return updatedRows.length > 0
          ? { outcome: 'SKIPPED_REFERENCED' }
          : { outcome: 'LEASE_LOST' };
      }

      // 4. Ejecutar el borrado en MinIO MIENTRAS se retienen los candados consultivos y el bloqueo de fila
      let storageOutcome: 'DELETED' | 'ALREADY_ABSENT';
      try {
        storageOutcome = await onUnreferenced();
      } catch (error) {
        return { outcome: 'STORAGE_ERROR', error };
      }

      // 5. Confirmar estado final condicionado estrictamente a la propiedad del lease (claim_token)
      const doneRes = await exec.execute(sql`
        UPDATE storage_cleanup_candidates
        SET status = ${storageOutcome},
            locked_until = NULL,
            claim_token = NULL,
            processed_at = now(),
            updated_at = now(),
            last_error = NULL
        WHERE id = ${candidate.id}::uuid
          AND status = 'PROCESSING'
          AND claim_token = ${candidate.claimToken}::uuid
        RETURNING id
      `);
      const doneRows = (doneRes as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
      return doneRows.length > 0 ? { outcome: storageOutcome } : { outcome: 'LEASE_LOST' };
    };

    if (typeof this.db.transaction === 'function') {
      return this.db.transaction(async (tx) => runGuarded(tx));
    }
    return runGuarded(this.db);
  }

  async markCompleted(
    id: string,
    claimToken: string,
    status: 'DELETED' | 'ALREADY_ABSENT' | 'SKIPPED_REFERENCED',
    detail?: string | null,
  ): Promise<boolean> {
    const res = await this.db.execute(sql`
      UPDATE storage_cleanup_candidates
      SET status = ${status},
          locked_until = NULL,
          claim_token = NULL,
          processed_at = now(),
          updated_at = now(),
          last_error = ${detail ?? null}
      WHERE id = ${id}::uuid
        AND status = 'PROCESSING'
        AND claim_token = ${claimToken}::uuid
      RETURNING id
    `);
    const rows = (res as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
    return rows.length > 0;
  }

  async markResolvedByKeys(
    items: readonly ResolveCleanupKeyInput[],
    status: 'DELETED' | 'ALREADY_ABSENT',
  ): Promise<number> {
    let updatedCount = 0;
    for (const item of items) {
      const bucket = item.bucket.trim();
      const objectKey = item.objectKey.trim();
      if (!bucket || !objectKey) continue;

      // La limpieza inmediata jamás modifica candidatos PROCESSING sin presentar su claim_token.
      const res = item.claimToken
        ? await this.db.execute(sql`
            UPDATE storage_cleanup_candidates
            SET status = ${status},
                locked_until = NULL,
                claim_token = NULL,
                processed_at = now(),
                updated_at = now(),
                last_error = NULL
            WHERE bucket = ${bucket}
              AND object_key = ${objectKey}
              AND status = 'PROCESSING'
              AND claim_token = ${item.claimToken}::uuid
            RETURNING id
          `)
        : await this.db.execute(sql`
            UPDATE storage_cleanup_candidates
            SET status = ${status},
                locked_until = NULL,
                claim_token = NULL,
                processed_at = now(),
                updated_at = now(),
                last_error = NULL
            WHERE bucket = ${bucket}
              AND object_key = ${objectKey}
              AND status = 'PENDING'
            RETURNING id
          `);
      const rows = (res as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
      updatedCount += rows.length;
    }
    return updatedCount;
  }

  async markFailedOrReschedule(
    id: string,
    claimToken: string,
    attempts: number,
    maxAttempts: number,
    errorMessage: string,
    nextAttemptAt: Date,
  ): Promise<'PENDING' | 'FAILED' | 'LEASE_LOST'> {
    const nextStatus: 'PENDING' | 'FAILED' = attempts >= maxAttempts ? 'FAILED' : 'PENDING';
    const res =
      nextStatus === 'FAILED'
        ? await this.db.execute(sql`
            UPDATE storage_cleanup_candidates
            SET status = 'FAILED',
                locked_until = NULL,
                claim_token = NULL,
                processed_at = now(),
                updated_at = now(),
                last_error = ${errorMessage.slice(0, 1000)}
            WHERE id = ${id}::uuid
              AND status = 'PROCESSING'
              AND claim_token = ${claimToken}::uuid
            RETURNING id
          `)
        : await this.db.execute(sql`
            UPDATE storage_cleanup_candidates
            SET status = 'PENDING',
                locked_until = NULL,
                claim_token = NULL,
                next_attempt_at = ${nextAttemptAt.toISOString()}::timestamptz,
                updated_at = now(),
                last_error = ${errorMessage.slice(0, 1000)}
            WHERE id = ${id}::uuid
              AND status = 'PROCESSING'
              AND claim_token = ${claimToken}::uuid
            RETURNING id
          `);
    const rows = (res as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
    return rows.length > 0 ? nextStatus : 'LEASE_LOST';
  }

  async markRejectedBucket(
    id: string,
    claimToken: string,
    errorMessage: string,
  ): Promise<boolean> {
    const res = await this.db.execute(sql`
      UPDATE storage_cleanup_candidates
      SET status = 'FAILED',
          locked_until = NULL,
          claim_token = NULL,
          processed_at = now(),
          updated_at = now(),
          last_error = ${errorMessage.slice(0, 1000)}
      WHERE id = ${id}::uuid
        AND status = 'PROCESSING'
        AND claim_token = ${claimToken}::uuid
      RETURNING id
    `);
    const rows = (res as unknown as { rows?: Array<{ id: string }> }).rows ?? [];
    return rows.length > 0;
  }

  async findByObjectKey(objectKey: string): Promise<StorageCleanupCandidate[]> {
    const res = await this.db.execute(sql`
      SELECT
        id, bucket, object_key, result_id, origin, reason, status,
        attempts, max_attempts, next_attempt_at, locked_until, claim_token,
        last_error, created_at, updated_at, processed_at
      FROM storage_cleanup_candidates
      WHERE object_key = ${objectKey}
      ORDER BY created_at DESC
    `);
    const rows = (res as unknown as { rows?: CleanupRow[] }).rows ?? [];
    return rows.map(mapRow);
  }

  async findTrackedObjectKeys(
    objectKeys: readonly string[],
  ): Promise<Map<string, StorageCleanupStatus>> {
    const map = new Map<string, StorageCleanupStatus>();
    if (objectKeys.length === 0) return map;

    for (const key of objectKeys) {
      const res = await this.db.execute(sql`
        SELECT object_key, status
        FROM storage_cleanup_candidates
        WHERE object_key = ${key}
        ORDER BY updated_at DESC
        LIMIT 1
      `);
      const rows =
        (res as unknown as { rows?: Array<{ object_key: string; status: string }> }).rows ?? [];
      if (rows[0]) {
        map.set(rows[0].object_key, rows[0].status as StorageCleanupStatus);
      }
    }
    return map;
  }

  async findReferencedObjectKeys(objectKeys: readonly string[]): Promise<Set<string>> {
    const referenced = new Set<string>();
    if (objectKeys.length === 0) return referenced;

    for (const key of objectKeys) {
      const isRef = await this.isObjectReferenced(key);
      if (isRef) {
        referenced.add(key);
      }
    }
    return referenced;
  }
}
