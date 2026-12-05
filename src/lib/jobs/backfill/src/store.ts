import type {
  BackfillDb,
  BackfillFailureRow,
  BackfillAction,
  BackfillRow,
  BackfillState,
  BackfillStatus
} from './types';

export type BackfillOutcome = 'processed' | 'skipped' | 'failed';

let outcomeColumn = {
  processed: 'processedCount',
  skipped: 'skippedCount',
  failed: 'failedCount'
} as const;

export let toBackfillState = (row: BackfillRow): BackfillState => {
  let processedCount = Number(row.processedCount);
  let skippedCount = Number(row.skippedCount);
  let failedCount = Number(row.failedCount);
  let enqueuedCount = Number(row.enqueuedCount);
  let totalEstimate = row.totalEstimate == null ? null : Number(row.totalEstimate);
  let finishedCount = processedCount + skippedCount + failedCount;

  let denominator = row.scanDone ? enqueuedCount : Math.max(totalEstimate ?? 0, enqueuedCount);
  let percent = denominator > 0 ? Math.min(100, (finishedCount / denominator) * 100) : null;
  if (row.status == 'completed' || row.status == 'completed_with_failures') percent = 100;

  return {
    key: row.key,
    status: row.status,
    pass: row.pass,
    scanDone: row.scanDone,
    totalEstimate,
    enqueuedCount,
    processedCount,
    skippedCount,
    failedCount,
    finishedCount,
    percent,
    lastError: row.lastError,
    pendingAction: row.pendingAction as BackfillAction | null,
    settleUntil: row.settleUntil,
    startedAt: row.startedAt,
    lastProgressAt: row.lastProgressAt,
    completedAt: row.completedAt
  };
};

export let createBackfillStore = (db: BackfillDb, key: string) => {
  let where = { key };

  let get = () => db.backfill.findUnique({ where });

  return {
    get,

    create: async (
      totalEstimate: number | null,
      status: 'running' | 'pending' = 'running'
    ): Promise<boolean> => {
      let now = new Date();

      try {
        await db.backfill.create({
          data: {
            key,
            status,
            pass: 1,
            totalEstimate,
            startedAt: now,
            lastProgressAt: now
          }
        });
        return true;
      } catch (error) {
        if (await get()) return false;
        throw error;
      }
    },

    // Compare-and-set on the cursor so a scan page that is retried after a crash cannot
    // count its items twice.
    advanceScan: async (d: {
      pass: number;
      from: string | null;
      to: string | null;
      enqueued: number;
      scanDone: boolean;
    }) => {
      let res = await db.backfill.updateMany({
        where: { key, status: 'running', pass: d.pass, cursor: d.from, scanDone: false },
        data: {
          ...(d.to != null ? { cursor: d.to } : {}),
          enqueuedCount: { increment: d.enqueued },
          scanDone: d.scanDone,
          lastProgressAt: new Date()
        }
      });

      return res.count > 0;
    },

    recordOutcome: (outcome: BackfillOutcome) =>
      db.backfill.update({
        where,
        data: { [outcomeColumn[outcome]]: { increment: 1 }, lastProgressAt: new Date() }
      }),

    recordFailure: async (d: {
      itemId: string;
      item: unknown;
      error: string;
      attempts: number;
    }) => {
      let data = {
        item: d.item as any,
        error: d.error,
        attempts: d.attempts,
        failedAt: new Date()
      };

      await db.backfillFailure.upsert({
        where: { backfillKey_itemId: { backfillKey: key, itemId: d.itemId } },
        create: { backfillKey: key, itemId: d.itemId, ...data },
        update: data
      });
      await db.backfill.update({ where, data: { lastError: d.error.slice(0, 2000) } });
    },

    failureCount: () => db.backfillFailure.count({ where: { backfillKey: key } }),

    takeFailures: (take: number) =>
      db.backfillFailure.findMany({
        where: { backfillKey: key },
        orderBy: { itemId: 'asc' },
        take
      }) as Promise<BackfillFailureRow[]>,

    listFailures: (d: { cursor?: string; take: number }) =>
      db.backfillFailure.findMany({
        where: { backfillKey: key, itemId: d.cursor ? { gt: d.cursor } : undefined },
        orderBy: { itemId: 'asc' },
        take: d.take
      }),

    removeFailures: (itemIds: string[]) =>
      db.backfillFailure.deleteMany({ where: { backfillKey: key, itemId: { in: itemIds } } }),

    transition: async (
      from: BackfillStatus[],
      data: Record<string, unknown>,
      extraWhere: Record<string, unknown> = {}
    ) => {
      let res = await db.backfill.updateMany({
        where: { key, status: { in: from }, ...extraWhere },
        data: { lastProgressAt: new Date(), ...data }
      });

      return res.count > 0;
    },

    requestAction: async (action: BackfillAction, from: BackfillStatus[]) => {
      let res = await db.backfill.updateMany({
        where: { key, status: { in: from }, pendingAction: null },
        data: { pendingAction: action }
      });

      return res.count > 0;
    },

    clearAction: () =>
      db.backfill.updateMany({ where, data: { pendingAction: null } }).then(() => {}),

    reopenForRetry: async (count: number) => {
      let res = await db.backfill.updateMany({
        where: { key, status: { in: ['running', 'completed_with_failures'] } },
        data: {
          status: 'running',
          completedAt: null,
          failedCount: { decrement: count },
          lastProgressAt: new Date()
        }
      });

      return res.count > 0;
    },

    touch: () =>
      db.backfill.updateMany({ where, data: { lastProgressAt: new Date() } }).then(() => {})
  };
};

export type BackfillStore = ReturnType<typeof createBackfillStore>;
