import { beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (payload: any, job: any) => Promise<void>;
type FakeQueue = {
  name: string;
  jobs: { data: any; opts?: any }[];
  handler?: Handler;
  pending: number;
};

let queues = new Map<string, FakeQueue>();

vi.mock('@lowerdeck/queue', () => ({
  pacedDelay: (d: { baseMs: number }) => ({ delay: d.baseMs }),
  combineQueueProcessors: (list: any[]) => ({
    start: async () => {
      for (let p of list) await p.start();
      return { close: async () => {} };
    }
  }),
  createQueue: (opts: { name: string }) => {
    let q: FakeQueue = { name: opts.name, jobs: [], pending: 0 };
    queues.set(opts.name, q);
    return {
      name: opts.name,
      getPendingJobCount: async () => q.pending,
      add: async (data: any, o?: any) => {
        q.jobs.push({ data, opts: o });
        return {};
      },
      addMany: async (list: any[]) => {
        for (let data of list) q.jobs.push({ data });
      },
      addManyWithOps: async (list: any[]) => {
        for (let i of list) q.jobs.push(i);
      },
      process: (cb: Handler) => ({
        start: async () => {
          q.handler = cb;
        }
      })
    };
  }
}));
vi.mock('@lowerdeck/cron', () => ({ createCron: () => ({ start: async () => {} }) }));

import { createBackfillAdmin } from './admin';
import { createBackfill } from './createBackfill';
import type { BackfillFailureRow, BackfillRow } from './types';

let matches = (row: any, where: any): boolean =>
  Object.entries(where ?? {}).every(([k, v]) => {
    if (v === undefined) return true;
    if (v && typeof v == 'object' && 'in' in (v as any)) return (v as any).in.includes(row[k]);
    return row[k] === v;
  });

let applyData = (row: any, data: any) => {
  for (let [k, v] of Object.entries(data)) {
    if (v && typeof v == 'object' && !(v instanceof Date)) {
      let inc = (v as any).increment;
      let dec = (v as any).decrement;
      if (inc != null) row[k] = Number(row[k]) + inc;
      else if (dec != null) row[k] = Number(row[k]) - dec;
      else row[k] = v;
    } else row[k] = v;
  }
};

let createDb = () => {
  let rows = new Map<string, BackfillRow>();
  let failures = new Map<string, BackfillFailureRow>();

  return {
    rows,
    failures,
    backfill: {
      findUnique: async (a: any) =>
        rows.has(a.where.key) ? { ...rows.get(a.where.key)! } : null,
      findMany: async () => [...rows.values()],
      create: async (a: any) => {
        if (rows.has(a.data.key)) throw new Error('unique');
        rows.set(a.data.key, {
          cursor: null,
          scanDone: false,
          enqueuedCount: 0,
          processedCount: 0,
          skippedCount: 0,
          failedCount: 0,
          lastError: null,
          settleUntil: null,
          pendingAction: null,
          completedAt: null,
          ...a.data
        });
      },
      update: async (a: any) => {
        let row = rows.get(a.where.key)!;
        applyData(row, a.data);
        return { ...row };
      },
      updateMany: async (a: any) => {
        let row = rows.get(a.where.key);
        if (!row || !matches(row, a.where)) return { count: 0 };
        applyData(row, a.data);
        return { count: 1 };
      }
    },
    backfillFailure: {
      upsert: async (a: any) => {
        let k = `${a.create.backfillKey}/${a.create.itemId}`;
        failures.set(k, { ...(failures.get(k) ?? a.create), ...a.update });
      },
      findMany: async (a: any) =>
        [...failures.values()]
          .filter(f => f.backfillKey == a.where.backfillKey)
          .slice(0, a.take),
      count: async (a: any) =>
        [...failures.values()].filter(f => f.backfillKey == a.where.backfillKey).length,
      deleteMany: async (a: any) => {
        let n = 0;
        for (let id of a.where.itemId.in) {
          if (failures.delete(`${a.where.backfillKey}/${id}`)) n++;
        }
        return { count: n };
      }
    }
  };
};

let ids = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: String(i + 1).padStart(3, '0') }));

// Runs queued jobs until both queues are empty, like a worker would.
let drain = async (key: string, opts?: { keepFinalize?: boolean }) => {
  let many = queues.get(`${key}/many`)!;
  let single = queues.get(`${key}/single`)!;

  for (let i = 0; i < 1000; i++) {
    let job =
      many.jobs[0]?.data.kind == 'finalize' && opts?.keepFinalize
        ? undefined
        : many.jobs.shift();
    let queue: FakeQueue = many;
    if (!job) {
      job = single.jobs.shift();
      queue = single;
    }
    if (!job) return;

    let handler = queue.handler!;
    let attempt = 0;
    while (true) {
      try {
        await handler(job.data, { attemptsMade: attempt, opts: { attempts: 3 } });
        break;
      } catch (e) {
        attempt++;
        if (attempt >= 3) throw e;
      }
    }
  }
  throw new Error('did not settle');
};

let setup = (
  overrides: Partial<Parameters<typeof createBackfill>[0]> & { all?: { id: string }[] } = {}
) => {
  let db = createDb();
  let all = overrides.all ?? ids(5);
  let done = new Set<string>();
  let seen: string[] = [];

  let backfill = createBackfill<{ id: string }>({
    db: db as any,
    key: 'test/thing/v1',
    redisUrl: 'redis://x',
    pageSize: 2,
    settleMs: 0,
    scan: async ({ cursor, take }) => ({
      items: all.filter(i => !cursor || i.id > cursor).slice(0, take)
    }),
    process: async item => {
      seen.push(item.id);
      done.add(item.id);
    },
    remaining: async () => all.filter(i => !done.has(i.id)).length,
    ...(overrides as any)
  });

  return { db, backfill, done, seen };
};

let boot = async (b: ReturnType<typeof setup>) => {
  await b.backfill.processor.start();
};

beforeEach(() => queues.clear());

describe('createBackfill', () => {
  it('runs to completion once and records counters', async () => {
    let b = setup();
    await boot(b);
    await drain('test/thing/v1');

    let state = (await b.backfill.state())!;
    expect(state.status).toBe('completed');
    expect(state.enqueuedCount).toBe(5);
    expect(state.processedCount).toBe(5);
    expect(state.percent).toBe(100);
    expect(b.seen).toEqual(['001', '002', '003', '004', '005']);
  });

  it('does not start again once the row exists', async () => {
    let b = setup();
    await boot(b);
    await drain('test/thing/v1');
    queues.get('test/thing/v1/many')!.jobs.length = 0;

    expect((await b.backfill.start()).started).toBe(false);
    expect(queues.get('test/thing/v1/many')!.jobs).toHaveLength(0);
  });

  it('does not auto-start when manual', async () => {
    let b = setup({ start: 'manual' });
    await boot(b);
    expect((await b.backfill.state())!.status).toBe('pending');
    expect(await b.backfill.recover()).toBe('none');
    expect(queues.get('test/thing/v1/many')!.jobs).toHaveLength(0);

    expect((await b.backfill.start()).started).toBe(true);
    await drain('test/thing/v1');
    expect((await b.backfill.state())!.status).toBe('completed');
  });

  it('carries out an action requested through the admin controls', async () => {
    let b = setup({ start: 'manual' });
    await boot(b);
    let admin = createBackfillAdmin(b.db as any);

    expect(await admin.start('test/thing/v1')).toBe(true);
    expect(await b.backfill.recover()).toBe('action');
    await drain('test/thing/v1');

    expect((await b.backfill.state())!.status).toBe('completed');
    expect((await b.backfill.state())!.pendingAction).toBeNull();
  });

  it('retries failures requested through the admin controls', async () => {
    let broken = true;
    let b = setup({
      process: async (item: any) => {
        if (item.id == '003' && broken) throw new Error('boom');
      },
      remaining: undefined
    });
    await boot(b);
    await drain('test/thing/v1');
    broken = false;

    let admin = createBackfillAdmin(b.db as any);
    expect(await admin.retryFailed('test/thing/v1')).toBe(true);
    await b.backfill.recover();
    await drain('test/thing/v1');
    await b.backfill.recover();

    let state = (await b.backfill.state())!;
    expect(state.status).toBe('completed');
    expect(state.pendingAction).toBeNull();
  });

  it('counts skipped items', async () => {
    let b = setup({
      process: async (item: any) => (item.id == '002' ? 'skipped' : undefined),
      remaining: undefined
    });
    await boot(b);
    await drain('test/thing/v1');

    let state = (await b.backfill.state())!;
    expect(state.skippedCount).toBe(1);
    expect(state.processedCount).toBe(4);
  });

  it('retries a failing item and only records the final failure', async () => {
    let calls = 0;
    let b = setup({
      process: async (item: any) => {
        if (item.id == '003') {
          calls++;
          throw new Error('boom');
        }
      },
      remaining: undefined
    });
    await boot(b);
    await drain('test/thing/v1');

    expect(calls).toBe(3);
    let state = (await b.backfill.state())!;
    expect(state.status).toBe('completed_with_failures');
    expect(state.failedCount).toBe(1);
    expect(state.processedCount).toBe(4);
    expect(b.db.failures.size).toBe(1);
    expect(state.lastError).toContain('boom');
  });

  it('retries failed items back to completion', async () => {
    let broken = true;
    let b = setup({
      process: async (item: any) => {
        if (item.id == '003' && broken) throw new Error('boom');
      },
      remaining: undefined
    });
    await boot(b);
    await drain('test/thing/v1');
    broken = false;

    expect(await b.backfill.retryFailed()).toBe(1);
    await drain('test/thing/v1');

    let state = (await b.backfill.state())!;
    expect(state.status).toBe('completed');
    expect(state.failedCount).toBe(0);
    expect(state.processedCount).toBe(5);
    expect(b.db.failures.size).toBe(0);
  });

  it('rescans when remaining says work is left', async () => {
    let skipFirstPass = true;
    let b = setup({
      process: async (item: any) => {
        if (item.id == '004' && skipFirstPass) {
          skipFirstPass = false;
          return 'skipped';
        }
        b.done.add(item.id);
      },
      remaining: async () => 5 - b.done.size
    });
    await boot(b);
    await drain('test/thing/v1');

    let state = (await b.backfill.state())!;
    expect(state.status).toBe('completed');
    expect(state.pass).toBe(2);
    expect(b.done.size).toBe(5);
  });

  it('does not rescan for items that failed permanently', async () => {
    let b = setup({
      process: async (item: any) => {
        if (item.id == '002') throw new Error('nope');
        b.done.add(item.id);
      }
    });
    await boot(b);
    await drain('test/thing/v1');

    let state = (await b.backfill.state())!;
    expect(state.status).toBe('completed_with_failures');
    expect(state.pass).toBe(1);
  });

  it('settles before completing and re-checks afterwards', async () => {
    let b = setup({ settleMs: 1000 });
    await boot(b);
    await drain('test/thing/v1', { keepFinalize: true });

    let state = (await b.backfill.state())!;
    expect(state.status).toBe('settling');

    let many = queues.get('test/thing/v1/many')!;
    expect(many.jobs[0]!.data).toEqual({ kind: 'finalize', pass: 1 });
    expect(many.jobs[0]!.opts.delay).toBe(1000);

    b.db.rows.get('test/thing/v1')!.settleUntil = new Date(Date.now() - 1);
    await drain('test/thing/v1');

    expect((await b.backfill.state())!.status).toBe('completed');
  });

  it('pauses the scan and resumes it', async () => {
    let b = setup();
    await boot(b);
    let many = queues.get('test/thing/v1/many')!;
    await many.handler!(many.jobs.shift()!.data, { attemptsMade: 0, opts: {} });

    expect(await b.backfill.pause()).toBe(true);
    await many.handler!(many.jobs.shift()!.data, { attemptsMade: 0, opts: {} });
    expect((await b.backfill.state())!.enqueuedCount).toBe(2);

    expect(await b.backfill.resume()).toBe(true);
    await drain('test/thing/v1');
    expect((await b.backfill.state())!.status).toBe('completed');
  });

  it('cancels', async () => {
    let b = setup();
    await boot(b);
    expect(await b.backfill.cancel()).toBe(true);
    await drain('test/thing/v1');
    expect((await b.backfill.state())!.status).toBe('cancelled');
  });

  it('does not double count a scan page that is replayed', async () => {
    let b = setup();
    await boot(b);
    let many = queues.get('test/thing/v1/many')!;
    let job = many.jobs.shift()!;

    await Promise.all([
      many.handler!(job.data, { attemptsMade: 0, opts: {} }),
      many.handler!(job.data, { attemptsMade: 1, opts: {} })
    ]);

    expect((await b.backfill.state())!.enqueuedCount).toBe(2);
  });

  it('recovers a run whose scan job was lost', async () => {
    let b = setup({ stallMs: 10 });
    await boot(b);
    queues.get('test/thing/v1/many')!.jobs.length = 0;
    b.db.rows.get('test/thing/v1')!.lastProgressAt = new Date(Date.now() - 1000);

    expect(await b.backfill.recover()).toBe('rescan');
    await drain('test/thing/v1');
    expect((await b.backfill.state())!.status).toBe('completed');
  });

  it('finishes a drained run whose counters fell short', async () => {
    let b = setup({ stallMs: 10 });
    await boot(b);
    await drain('test/thing/v1');
    let row = b.db.rows.get('test/thing/v1')!;
    Object.assign(row, {
      status: 'running',
      completedAt: null,
      enqueuedCount: 6,
      lastProgressAt: new Date(Date.now() - 1000)
    });

    expect(await b.backfill.recover()).toBe('finish');
    expect((await b.backfill.state())!.status).toBe('completed');
  });

  it('computes an estimate from count', async () => {
    let b = setup({ count: async () => 5 });
    await boot(b);
    expect((await b.backfill.state())!.totalEstimate).toBe(5);
  });
});
