export interface LockHandle {
  key: string;
  token: string;
  release(): Promise<void>;
}

export interface DistributedLockPort {
  acquire(key: string, ttlMs?: number): Promise<LockHandle | null>;
}
