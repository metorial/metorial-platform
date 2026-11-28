export type BackfillStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'settling'
  | 'completed'
  | 'completed_with_failures'
  | 'cancelled';

export let activeBackfillStatuses: BackfillStatus[] = [
  'pending',
  'running',
  'paused',
  'settling'
];

export type BackfillAction = 'start' | 'resume' | 'retry_failed';

export interface BackfillRow {
  key: string;
  status: BackfillStatus;
  pass: number;
  cursor: string | null;
  scanDone: boolean;
  totalEstimate: bigint | number | null;
  enqueuedCount: bigint | number;
  processedCount: bigint | number;
  skippedCount: bigint | number;
  failedCount: bigint | number;
  lastError: string | null;
  pendingAction: string | null;
  settleUntil: Date | null;
  startedAt: Date;
  lastProgressAt: Date;
  completedAt: Date | null;
}

export interface BackfillFailureRow {
  backfillKey: string;
  itemId: string;
  item: unknown;
  error: string;
  attempts: number;
  failedAt: Date;
}

export interface BackfillDelegate {
  findUnique(args: any): Promise<BackfillRow | null>;
  findMany(args: any): Promise<BackfillRow[]>;
  create(args: any): Promise<unknown>;
  update(args: any): Promise<BackfillRow>;
  updateMany(args: any): Promise<{ count: number }>;
}

export interface BackfillFailureDelegate {
  upsert(args: any): Promise<unknown>;
  findMany(args: any): Promise<BackfillFailureRow[]>;
  count(args: any): Promise<number>;
  deleteMany(args: any): Promise<{ count: number }>;
}

export interface BackfillDb {
  backfill: BackfillDelegate;
  backfillFailure: BackfillFailureDelegate;
}

export interface BackfillState {
  key: string;
  status: BackfillStatus;
  pass: number;
  scanDone: boolean;
  totalEstimate: number | null;
  enqueuedCount: number;
  processedCount: number;
  skippedCount: number;
  failedCount: number;
  finishedCount: number;
  percent: number | null;
  lastError: string | null;
  pendingAction: BackfillAction | null;
  settleUntil: Date | null;
  startedAt: Date;
  lastProgressAt: Date;
  completedAt: Date | null;
}
