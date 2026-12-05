import { combineQueueProcessors, createQueue, pacedDelay } from '@lowerdeck/queue';
import type { IQueueProcessor } from '@lowerdeck/queue';
import { createBackfillStore, toBackfillState } from './store';
import type { BackfillAction, BackfillDb, BackfillRow, BackfillState } from './types';

export let BACKFILL_PAGE_SIZE = 500;
export let BACKFILL_MAX_ATTEMPTS = 5;
export let BACKFILL_DEFAULT_SETTLE_MS = 60 * 60_000;
export let BACKFILL_DEFAULT_STALL_MS = 15 * 60_000;
export let BACKFILL_DEFAULT_MAX_PASSES = 3;

export type BackfillItem = { id: string } & Record<string, unknown>;

export type BackfillItemResult = 'processed' | 'skipped' | void;

export interface BackfillOptions<Item extends BackfillItem> {
  db: BackfillDb;
  // Stable identity of the run. Bump the version suffix (`mod/thing/v2`) to run it again.
  key: string;
  redisUrl: string;

  // `auto` starts when a worker boots and finds no row; `manual` waits for `start()`.
  start?: 'auto' | 'manual';

  // Return at most `take` items ordered by a stable key. A page shorter than `take` ends the
  // scan. `cursor` defaults to the last item id.
  scan: (d: { cursor?: string; take: number }) => Promise<{ items: Item[]; cursor?: string }>;
  // Must be idempotent: a job can run more than once.
  process: (item: Item) => Promise<BackfillItemResult>;

  count?: () => Promise<number>;
  // Rows that still need the backfill. Used to verify completion and to re-scan if the
  // counters were wrong or old code kept writing unmigrated rows.
  remaining?: () => Promise<number>;

  pageSize?: number;
  pacing?: { baseMs: number; jitterMs: number };
  item?: { concurrency: number; limiter?: { max: number; duration: number } };
  maxAttempts?: number;
  settleMs?: number;
  maxPasses?: number;
  stallMs?: number;
}

type ManyJob = { kind: 'scan' | 'finalize'; pass: number };
type SingleJob<Item> = { pass: number; item: Item };

let errorMessage = (error: unknown) =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

export let createBackfill = <Item extends BackfillItem>(d: BackfillOptions<Item>) => {
  let store = createBackfillStore(d.db, d.key);

  let pageSize = d.pageSize ?? BACKFILL_PAGE_SIZE;
  let maxAttempts = d.maxAttempts ?? BACKFILL_MAX_ATTEMPTS;
  let settleMs = d.settleMs ?? BACKFILL_DEFAULT_SETTLE_MS;
  let maxPasses = d.maxPasses ?? BACKFILL_DEFAULT_MAX_PASSES;
  let stallMs = d.stallMs ?? BACKFILL_DEFAULT_STALL_MS;
  let pacing = d.pacing ?? { baseMs: 250, jitterMs: 1_250 };

  let manyQueue = createQueue<ManyJob>({
    name: `${d.key}/many`,
    redisUrl: d.redisUrl,
    workerOpts: { concurrency: 1 }
  });

  let singleQueue = createQueue<SingleJob<Item>>({
    name: `${d.key}/single`,
    redisUrl: d.redisUrl,
    jobOpts: { attempts: maxAttempts },
    workerOpts: d.item ?? { concurrency: 5, limiter: { max: 10, duration: 1000 } }
  });

  let enqueueScan = (pass: number, jobId?: string) =>
    manyQueue.add({ kind: 'scan', pass }, { id: jobId ?? `${d.key}/scan/${pass}` });

  let enqueueFinalize = (pass: number, delay: number) =>
    manyQueue.add({ kind: 'finalize', pass }, { delay });

  let complete = async (row: BackfillRow, failures: number) => {
    await store.transition(
      ['running', 'settling'],
      {
        status: failures > 0 ? 'completed_with_failures' : 'completed',
        completedAt: new Date(),
        settleUntil: null
      },
      { pass: row.pass }
    );
  };

  let finish = async (row: BackfillRow) => {
    let failures = await store.failureCount();

    if (d.remaining) {
      let left = await d.remaining();

      // Items that exhausted their retries stay "remaining", so they must not trigger a rescan.
      if (left > failures) {
        if (row.pass >= maxPasses) {
          await store.transition(
            ['running', 'settling'],
            {
              status: 'completed_with_failures',
              completedAt: new Date(),
              settleUntil: null,
              lastError: `${left - failures} items still remaining after ${maxPasses} passes`
            },
            { pass: row.pass }
          );
          return;
        }

        let moved = await store.transition(
          ['running', 'settling'],
          {
            pass: row.pass + 1,
            cursor: null,
            scanDone: false,
            status: 'running',
            settleUntil: null
          },
          { pass: row.pass }
        );
        if (moved) await enqueueScan(row.pass + 1);
        return;
      }

      if (settleMs > 0 && row.status == 'running') {
        let moved = await store.transition(
          ['running'],
          { status: 'settling', settleUntil: new Date(Date.now() + settleMs) },
          { pass: row.pass }
        );
        if (moved) await enqueueFinalize(row.pass, settleMs);
        return;
      }
    }

    await complete(row, failures);
  };

  let maybeFinish = async (row: BackfillRow | null) => {
    if (!row || row.status != 'running' || !row.scanDone) return;

    let finished =
      Number(row.processedCount) + Number(row.skippedCount) + Number(row.failedCount);
    if (finished < Number(row.enqueuedCount)) return;

    await finish(row);
  };

  let manyProcessor = manyQueue.process(async job => {
    let row = await store.get();
    if (!row || row.pass != job.pass) return;

    if (job.kind == 'finalize') {
      if (row.status != 'settling') return;

      let wait = row.settleUntil ? row.settleUntil.getTime() - Date.now() : 0;
      if (wait > 0) {
        await enqueueFinalize(row.pass, wait);
        return;
      }

      await finish(row);
      return;
    }

    if (row.status != 'running' || row.scanDone) return;

    let page = await d.scan({ cursor: row.cursor ?? undefined, take: pageSize });
    let scanDone = page.items.length < pageSize;
    let nextCursor = page.cursor ?? page.items[page.items.length - 1]?.id ?? null;

    if (page.items.length > 0) {
      await singleQueue.addManyWithOps(
        page.items.map(item => ({
          data: { pass: row.pass, item },
          opts: { id: `${d.key}/${row.pass}/${item.id}` }
        }))
      );
    }

    let advanced = await store.advanceScan({
      pass: row.pass,
      from: row.cursor,
      to: nextCursor,
      enqueued: page.items.length,
      scanDone
    });
    if (!advanced) return;

    if (!scanDone) {
      await manyQueue.add({ kind: 'scan', pass: row.pass }, pacedDelay(pacing));
      return;
    }

    await maybeFinish(await store.get());
  });

  let singleProcessor = singleQueue.process(async (data, job) => {
    let outcome: 'processed' | 'skipped' | 'failed';

    try {
      outcome = (await d.process(data.item)) == 'skipped' ? 'skipped' : 'processed';
    } catch (error) {
      let attemptLimit = job.opts?.attempts ?? maxAttempts;
      if (job.attemptsMade + 1 < attemptLimit) throw error;

      console.error(`[BACKFILL ${d.key}] item ${data.item.id} failed permanently`, error);

      await store.recordFailure({
        itemId: data.item.id,
        item: data.item,
        error: errorMessage(error),
        attempts: job.attemptsMade + 1
      });
      outcome = 'failed';
    }

    await maybeFinish(await store.recordOutcome(outcome));
  });

  let estimate = async () => {
    if (!d.count) return null;

    try {
      return await d.count();
    } catch (error) {
      console.error(`[BACKFILL ${d.key}] count failed`, error);
      return null;
    }
  };

  let start = async () => {
    let existing = await store.get();

    if (existing) {
      if (existing.status != 'pending') return { started: false };

      let moved = await store.transition(['pending'], {
        status: 'running',
        startedAt: new Date(),
        totalEstimate: await estimate()
      });
      if (!moved) return { started: false };

      await enqueueScan(existing.pass);
      return { started: true };
    }

    if (!(await store.create(await estimate()))) return { started: false };

    await enqueueScan(1);
    return { started: true };
  };

  let state = async (): Promise<BackfillState | null> => {
    let row = await store.get();
    return row ? toBackfillState(row) : null;
  };

  let resume = async () => {
    let row = await store.get();
    if (!row) return false;

    let resumed = await store.transition(['paused'], { status: 'running' });
    if (!resumed) return false;

    if (row.scanDone) await maybeFinish({ ...row, status: 'running' });
    else await enqueueScan(row.pass, `${d.key}/scan/${row.pass}/resume/${Date.now()}`);
    return true;
  };

  let retryFailed = async (opts?: { limit?: number }) => {
    let failures = await store.takeFailures(opts?.limit ?? pageSize);
    if (failures.length == 0) return 0;

    let row = await store.get();
    if (!row) return 0;

    if (!(await store.reopenForRetry(failures.length))) return 0;
    await store.removeFailures(failures.map(f => f.itemId));

    let stamp = Date.now();
    await singleQueue.addManyWithOps(
      failures.map(f => ({
        data: { pass: row.pass, item: f.item as Item },
        opts: { id: `${d.key}/retry/${stamp}/${f.itemId}` }
      }))
    );

    return failures.length;
  };

  // Carries out what the admin API asked for. Only workers own the queues, so the API
  // records the request and the watchdog performs it.
  let applyPendingAction = async (action: BackfillAction) => {
    if (action == 'start') await start();
    else if (action == 'resume') await resume();
    else if ((await retryFailed()) > 0) return;

    await store.clearAction();
  };

  let processor: IQueueProcessor = {
    start: async () => {
      let running = await combineQueueProcessors([manyProcessor, singleProcessor]).start();

      try {
        if (d.start == 'manual') await store.create(null, 'pending');
        else await start();
      } catch (error) {
        // The watchdog picks up a row whose first job never got queued.
        console.error(`[BACKFILL ${d.key}] could not start`, error);
      }

      return running;
    }
  };

  return {
    key: d.key,
    processor,
    start,
    state,

    pause: () => store.transition(['running'], { status: 'paused' }),

    resume,

    cancel: () =>
      store.transition(['pending', 'running', 'paused', 'settling'], {
        status: 'cancelled',
        completedAt: new Date(),
        settleUntil: null
      }),

    retryFailed,

    listFailures: (opts?: { cursor?: string; take?: number }) =>
      store.listFailures({ cursor: opts?.cursor, take: opts?.take ?? 100 }),

    // Run periodically (see createBackfillWatchdog). Restarts a run whose jobs were lost and
    // closes one whose counters never reached the finish line.
    recover: async () => {
      let row = await store.get();
      if (!row) {
        if (d.start == 'manual') return 'none';
        return (await start()).started ? 'started' : 'none';
      }

      if (row.pendingAction) {
        await applyPendingAction(row.pendingAction as BackfillAction);
        return 'action';
      }

      let stalled = Date.now() - row.lastProgressAt.getTime() > stallMs;
      if (!stalled) return 'none';

      if (row.status == 'running' && !row.scanDone) {
        await store.touch();
        await enqueueScan(row.pass, `${d.key}/scan/${row.pass}/recover/${Date.now()}`);
        return 'rescan';
      }

      if (row.status == 'running' && row.scanDone) {
        if ((await singleQueue.getPendingJobCount()) > 0) return 'none';

        await store.touch();
        await finish(row);
        return 'finish';
      }

      if (row.status == 'settling') {
        await store.touch();
        await enqueueFinalize(row.pass, 0);
        return 'finalize';
      }

      return 'none';
    }
  };
};

export type Backfill = ReturnType<typeof createBackfill>;
