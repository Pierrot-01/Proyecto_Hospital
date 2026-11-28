export const STORAGE_CLEANUP_REPOSITORY = 'StorageCleanupRepository';

export type StorageCleanupOrigin =
  | 'RECTIFY_POST_COMMIT'
  | 'UPLOAD_COMPENSATION_FAILED'
  | 'MANUAL_CANDIDATE';

export type StorageCleanupStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'DELETED'
  | 'ALREADY_ABSENT'
  | 'SKIPPED_REFERENCED'
  | 'FAILED';

export interface StorageCleanupCandidate {
  id: string;
  bucket: string;
  objectKey: string;
  resultId: string | null;
  origin: StorageCleanupOrigin;
  reason: string;
  status: StorageCleanupStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  lockedUntil: Date | null;
  claimToken: string | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
  processedAt: Date | null;
}

export interface RegisterCleanupCandidateInput {
  bucket?: string;
  objectKey: string;
  resultId?: string | null;
  origin: StorageCleanupOrigin;
  reason: string;
  maxAttempts?: number;
}

export interface ResolveCleanupKeyInput {
  bucket: string;
  objectKey: string;
  claimToken?: string | undefined;
}

export type CandidateGuardResult =
  | { outcome: 'DELETED' | 'ALREADY_ABSENT' }
  | { outcome: 'SKIPPED_REFERENCED' }
  | { outcome: 'LEASE_LOST' }
  | { outcome: 'STORAGE_ERROR'; error: unknown };

export interface StorageCleanupRepository {
  registerCandidates(items: readonly RegisterCleanupCandidateInput[]): Promise<string[]>;
  claimBatch(limit: number, leaseSeconds: number): Promise<StorageCleanupCandidate[]>;
  isObjectReferenced(objectKey: string, resultId?: string | null): Promise<boolean>;
  verifyUnreferencedAndRun(
    candidate: Pick<StorageCleanupCandidate, 'id' | 'bucket' | 'objectKey' | 'resultId' | 'claimToken'>,
    onUnreferenced: () => Promise<'DELETED' | 'ALREADY_ABSENT'>,
  ): Promise<CandidateGuardResult>;
  markCompleted(
    id: string,
    claimToken: string,
    status: 'DELETED' | 'ALREADY_ABSENT' | 'SKIPPED_REFERENCED',
    detail?: string | null,
  ): Promise<boolean>;
  markResolvedByKeys(
    items: readonly ResolveCleanupKeyInput[],
    status: 'DELETED' | 'ALREADY_ABSENT',
  ): Promise<number>;
  markFailedOrReschedule(
    id: string,
    claimToken: string,
    attempts: number,
    maxAttempts: number,
    errorMessage: string,
    nextAttemptAt: Date,
  ): Promise<'PENDING' | 'FAILED' | 'LEASE_LOST'>;
  markRejectedBucket(id: string, claimToken: string, errorMessage: string): Promise<boolean>;
  findByObjectKey(objectKey: string): Promise<StorageCleanupCandidate[]>;
  findTrackedObjectKeys(objectKeys: readonly string[]): Promise<Map<string, StorageCleanupStatus>>;
  findReferencedObjectKeys(objectKeys: readonly string[]): Promise<Set<string>>;
}
