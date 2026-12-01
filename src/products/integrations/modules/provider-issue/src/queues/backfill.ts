import { createBackfill, createBackfillWatchdog } from '@lowerdeck/backfill';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { env } from '../env';
import { providerIssueRecorderService } from '../services/providerIssueRecorder';

// Rows created after the cutoff are attached to issues by the live write paths.
let BACKFILL_CUTOFF = new Date('2026-11-28T00:00:00.000Z');

let itemOpts = { concurrency: 5, limiter: { max: 50, duration: 1000 } };

let baseWhere = { issueOid: null, createdAt: { lt: BACKFILL_CUTOFF } };

let withCursor = (cursor: string | undefined) => ({
  ...baseWhere,
  oid: cursor ? { gt: BigInt(cursor) } : undefined
});

let page = (cursor: string | undefined, take: number) => ({
  select: { oid: true, id: true },
  orderBy: { oid: 'asc' as const },
  take,
  where: withCursor(cursor)
});

let toPage = (rows: { oid: bigint; id: string }[]) => ({
  items: rows.map(row => ({ id: row.id })),
  cursor: rows.length ? String(rows[rows.length - 1]!.oid) : undefined
});

let sessionErrorWhere = { ...baseWhere, isProcessing: false };
let authConfigErrorWhere = { ...baseWhere, isProcessing: false };

export let providerIssueSessionErrorBackfill = createBackfill({
  db,
  key: 'sub/pis/backfill/sessionError/v1',
  redisUrl: env.service.REDIS_URL,
  start: 'auto',
  item: itemOpts,
  scan: async ({ cursor, take }) =>
    toPage(
      await db.sessionError.findMany({
        ...page(cursor, take),
        where: { ...withCursor(cursor), isProcessing: false }
      })
    ),
  count: () => db.sessionError.count({ where: sessionErrorWhere }),
  process: async item => {
    await providerIssueRecorderService.recordSessionError({ sessionErrorId: item.id });
  }
});

export let providerIssueAuthConfigErrorBackfill = createBackfill({
  db,
  key: 'sub/pis/backfill/authConfigError/v1',
  redisUrl: env.service.REDIS_URL,
  start: 'auto',
  item: itemOpts,
  scan: async ({ cursor, take }) =>
    toPage(
      await db.providerAuthConfigError.findMany({
        ...page(cursor, take),
        where: { ...withCursor(cursor), isProcessing: false }
      })
    ),
  count: () => db.providerAuthConfigError.count({ where: authConfigErrorWhere }),
  process: async item => {
    await providerIssueRecorderService.recordAuthConfigError({ authConfigErrorId: item.id });
  }
});

export let providerIssueProtoGuardAlertBackfill = createBackfill({
  db,
  key: 'sub/pis/backfill/protoGuardAlert/v1',
  redisUrl: env.service.REDIS_URL,
  start: 'auto',
  item: itemOpts,
  scan: async ({ cursor, take }) =>
    toPage(await db.protoGuardAlert.findMany(page(cursor, take))),
  count: () => db.protoGuardAlert.count({ where: baseWhere }),
  process: async item => {
    await providerIssueRecorderService.recordProtoGuardAlert({ protoGuardAlertId: item.id });
  }
});

export let providerIssueBackfills = [
  providerIssueSessionErrorBackfill,
  providerIssueAuthConfigErrorBackfill,
  providerIssueProtoGuardAlertBackfill
];

let providerIssueBackfillWatchdog = createBackfillWatchdog({
  name: 'sub/pis/backfill/watchdog',
  redisUrl: env.service.REDIS_URL,
  backfills: providerIssueBackfills
});

export let providerIssueBackfillProcessors = combineQueueProcessors([
  ...providerIssueBackfills.map(backfill => backfill.processor),
  providerIssueBackfillWatchdog
]);
