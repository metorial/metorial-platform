import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, pacedDelay } from '@lowerdeck/queue';
import { createQueueCheckpoint } from '@lowerdeck/queue-checkpoint';
import { db, type Prisma } from '@metorial-subspace/db';
import {
  isAutoGenerationEnabled,
  securityReviewRedisUrl,
  securityReviewRequestId,
  securityReviewRequestQueue,
  type SecurityReviewRequest
} from '@metorial-subspace/module-security-review-request';
import { getPendingSecurityReviewRunCount } from './run';
import {
  SPEC_CHANGE_PAGE_DELAY_MS,
  SPEC_CHANGE_SCANNER_NAME,
  specChangeScanQueue
} from './specChangeQueue';

let INITIAL_LOOKBACK_MS = 24 * 60 * 60_000;
let PAGE_SIZE = 100;
let PAGE_JITTER_MS = 10_000;
let PENDING_HIGH_WATERMARK = 5_000;
let PENDING_LOW_WATERMARK = 2_000;

let checkpoint = createQueueCheckpoint({ db, queue: SPEC_CHANGE_SCANNER_NAME });

// Previously queued full-scan continuations have no lower bound. The hourly scan resumes from
// the existing checkpoint, which those jobs only advanced after the last page.
let legacyScanProcessor = createQueue<unknown>({
  name: `${SPEC_CHANGE_SCANNER_NAME}/many`,
  redisUrl: securityReviewRedisUrl,
  workerOpts: { concurrency: 1 }
}).process(async () => {});

let scanCron = createCron(
  {
    name: `${SPEC_CHANGE_SCANNER_NAME}/cron`,
    redisUrl: securityReviewRedisUrl,
    cron: '7 * * * *'
  },
  async () => {
    if (!isAutoGenerationEnabled()) return;

    let until = new Date();
    let since = (await checkpoint.since()) ?? new Date(until.getTime() - INITIAL_LOOKBACK_MS);

    await specChangeScanQueue.add(
      { kind: 'incremental', since: since.toISOString(), until: until.toISOString() },
      { deduplication: { id: 'incremental' } }
    );
  }
);

let backfillEligibility = {
  OR: [
    { toVersion: { securityReviews: { some: { status: 'active', isAdminDisabled: false } } } },
    {
      fromVersion: { securityReviews: { some: { scope: 'global' } } },
      toVersion: {
        slateVersionOid: { not: null },
        OR: [
          { isCurrent: true },
          { currentVersionForEnvironments: { some: {} } },
          {
            providerDeploymentVersions: {
              some: { defaultForDeployment: { some: { status: 'active' } } }
            }
          }
        ]
      }
    }
  ]
} satisfies Prisma.ProviderVersionSpecificationChangeWhereInput;

let scanProcessor = specChangeScanQueue.process(async (job, _, { defer }) => {
  if (!isAutoGenerationEnabled()) return;

  let [requests, runs] = await Promise.all([
    securityReviewRequestQueue.getPendingJobCount(),
    getPendingSecurityReviewRunCount()
  ]);
  let pending = requests + runs;
  let delay = pacedDelay({
    baseMs: SPEC_CHANGE_PAGE_DELAY_MS,
    jitterMs: PAGE_JITTER_MS
  }).delay;

  if (pending >= (job.paused ? PENDING_LOW_WATERMARK : PENDING_HIGH_WATERMARK - PAGE_SIZE)) {
    return await defer(delay, { ...job, paused: true });
  }

  let changes = await db.providerVersionSpecificationChange.findMany({
    where: {
      createdAt: { gte: new Date(job.since), lt: new Date(job.until) },
      id: job.cursor ? { gt: job.cursor } : undefined,
      ...(job.kind == 'backfill' ? backfillEligibility : {})
    },
    orderBy: { id: 'asc' },
    take: PAGE_SIZE,
    select: { id: true }
  });

  if (changes.length) {
    await securityReviewRequestQueue.addManyWithOps(
      changes.map(change => {
        let request: SecurityReviewRequest = { subject: 'specChange', id: change.id };

        return { data: request, opts: { id: securityReviewRequestId(request) } };
      })
    );
  }

  if (changes.length == PAGE_SIZE) {
    return await defer(delay, {
      ...job,
      cursor: changes[changes.length - 1]!.id,
      paused: undefined
    });
  }

  if (job.kind == 'incremental') await checkpoint.commit(new Date(job.until));
});

export let securityReviewSpecChangeProcessors = combineQueueProcessors([
  legacyScanProcessor,
  scanProcessor,
  scanCron
]);
