import { createBackfillStore, toBackfillState } from './store';
import type { BackfillDb, BackfillState, BackfillStatus } from './types';

// Queue-free controls for processes that don't run workers (the admin API). Anything that
// needs a queue is recorded on the row and carried out by the backfill's watchdog.
export let createBackfillAdmin = (db: BackfillDb) => {
  let view = (key: string) => createBackfillStore(db, key);

  return {
    list: async (opts?: {
      status?: BackfillStatus[];
      take?: number;
    }): Promise<BackfillState[]> => {
      let rows = await db.backfill.findMany({
        where: opts?.status ? { status: { in: opts.status } } : undefined,
        orderBy: { startedAt: 'desc' },
        take: opts?.take ?? 200
      });

      return rows.map(toBackfillState);
    },

    get: async (key: string) => {
      let row = await view(key).get();
      return row ? toBackfillState(row) : null;
    },

    listFailures: (key: string, opts?: { cursor?: string; take?: number }) =>
      view(key).listFailures({ cursor: opts?.cursor, take: opts?.take ?? 100 }),

    start: (key: string) => view(key).requestAction('start', ['pending']),

    pause: (key: string) => view(key).transition(['running'], { status: 'paused' }),

    resume: (key: string) => view(key).requestAction('resume', ['paused']),

    cancel: (key: string) =>
      view(key).transition(['pending', 'running', 'paused', 'settling'], {
        status: 'cancelled',
        completedAt: new Date(),
        settleUntil: null
      }),

    retryFailed: (key: string) =>
      view(key).requestAction('retry_failed', ['running', 'completed_with_failures'])
  };
};

export type BackfillAdmin = ReturnType<typeof createBackfillAdmin>;
