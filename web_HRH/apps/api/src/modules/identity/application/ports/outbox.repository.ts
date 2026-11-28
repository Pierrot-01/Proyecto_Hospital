export interface OutboxMessage {
  id: string;
  eventType: string;
  payload: Record<string, unknown>;
  attempts: number;
}

export interface OutboxRepository {
  enqueue(eventType: string, payload: Record<string, unknown>): Promise<void>;
  claimBatch(limit: number): Promise<OutboxMessage[]>;
  markSent(id: string): Promise<void>;
  markFailed(id: string, error: string, attempts: number): Promise<void>;
}
