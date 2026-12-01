import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  enabled: vi.fn(),
  add: vi.fn(),
  publish: vi.fn(),
  pendingRequests: vi.fn(),
  pendingRuns: vi.fn(),
  findChanges: vi.fn(),
  since: vi.fn(),
  commit: vi.fn(),
  defer: vi.fn(),
  cron: vi.fn(),
  processors: new Map<
    string,
    (job: any, bullJob?: unknown, controls?: unknown) => Promise<void>
  >()
}));

vi.mock('@lowerdeck/cron', () => ({
  createCron: (_: unknown, handler: () => Promise<void>) =>
    mocks.cron.mockImplementation(handler)
}));
vi.mock('@lowerdeck/queue', () => ({
  createQueue: (options: { name: string }) => ({
    add: mocks.add,
    process: (handler: (job: any) => Promise<void>) =>
      mocks.processors.set(options.name, handler)
  }),
  pacedDelay: () => ({ delay: 25_000 }),
  combineQueueProcessors: (processors: unknown[]) => processors
}));
vi.mock('@lowerdeck/queue-checkpoint', () => ({
  createQueueCheckpoint: () => ({ since: mocks.since, commit: mocks.commit })
}));
vi.mock('@metorial-subspace/db', () => ({
  db: { providerVersionSpecificationChange: { findMany: mocks.findChanges } }
}));
vi.mock('@metorial-subspace/module-security-review-request', () => ({
  isAutoGenerationEnabled: mocks.enabled,
  securityReviewRedisUrl: 'redis://test',
  securityReviewRequestId: (request: { id: string }) => `change:${request.id}`,
  securityReviewRequestQueue: {
    getPendingJobCount: mocks.pendingRequests,
    addManyWithOps: mocks.publish
  }
}));
vi.mock('./run', () => ({ getPendingSecurityReviewRunCount: mocks.pendingRuns }));

import { enqueueSecurityReviewSpecChangeBackfill } from './specChangeQueue';
import './specChangeScan';

let now = new Date('2026-11-28T10:00:00Z');
let previousDay = new Date('2026-11-27T10:00:00Z');
let scanJob = {
  kind: 'incremental',
  since: previousDay.toISOString(),
  until: now.toISOString()
};

let processPage = (job: typeof scanJob & { cursor?: string; paused?: boolean }) =>
  mocks.processors.get('sub/srev/scan/spec-change/page')!(job, undefined, {
    defer: mocks.defer
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.clearAllMocks();
  mocks.enabled.mockReturnValue(true);
  mocks.since.mockResolvedValue(undefined);
  mocks.pendingRequests.mockResolvedValue(0);
  mocks.pendingRuns.mockResolvedValue(0);
  mocks.findChanges.mockResolvedValue([]);
  mocks.publish.mockResolvedValue(undefined);
});

afterEach(() => vi.useRealTimers());

describe('provider specification-change scanner', () => {
  it('skips scheduled, queued and legacy work when generation is disabled', async () => {
    mocks.enabled.mockReturnValue(false);

    await mocks.cron();
    await processPage(scanJob);
    await mocks.processors.get('sub/srev/scan/spec-change/many')!({ fullPass: true });

    expect(mocks.since).not.toHaveBeenCalled();
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.pendingRequests).not.toHaveBeenCalled();
    expect(mocks.findChanges).not.toHaveBeenCalled();
    expect(mocks.commit).not.toHaveBeenCalled();
  });

  it('starts a bounded first scan and uses an existing watermark thereafter', async () => {
    await mocks.cron();

    let watermark = new Date('2026-11-28T08:55:00Z');
    mocks.since.mockResolvedValue(watermark);
    await mocks.cron();

    let options = { deduplication: { id: 'incremental' } };
    expect(mocks.add).toHaveBeenNthCalledWith(1, scanJob, options);
    expect(mocks.add).toHaveBeenNthCalledWith(
      2,
      { ...scanJob, since: watermark.toISOString() },
      options
    );
  });

  it('reserves space for one page and waits for the lower threshold after pausing', async () => {
    let job = { ...scanJob, cursor: 'change_1' };
    mocks.pendingRequests.mockResolvedValue(4_500);
    mocks.pendingRuns.mockResolvedValue(450);

    await processPage(job);

    mocks.pendingRequests.mockResolvedValue(1_900);
    mocks.pendingRuns.mockResolvedValue(200);
    await processPage({ ...job, paused: true });

    expect(mocks.defer).toHaveBeenCalledTimes(2);
    expect(mocks.defer).toHaveBeenLastCalledWith(25_000, { ...job, paused: true });
    expect(mocks.findChanges).not.toHaveBeenCalled();

    mocks.pendingRuns.mockResolvedValue(50);
    await processPage({ ...job, paused: true });

    expect(mocks.findChanges).toHaveBeenCalledWith({
      where: { createdAt: { gte: previousDay, lt: now }, id: { gt: 'change_1' } },
      orderBy: { id: 'asc' },
      take: 100,
      select: { id: true }
    });
    expect(mocks.commit).toHaveBeenCalledExactlyOnceWith(now);
  });

  it('advances the cursor only after a complete page has been published', async () => {
    let changes = Array.from({ length: 100 }, (_, index) => ({ id: `change_${index}` }));
    mocks.findChanges.mockResolvedValue(changes);
    mocks.publish.mockRejectedValueOnce(new Error('Publish failed'));

    await expect(processPage(scanJob)).rejects.toThrow('Publish failed');
    expect(mocks.defer).not.toHaveBeenCalled();
    expect(mocks.commit).not.toHaveBeenCalled();

    await processPage(scanJob);

    expect(mocks.publish.mock.lastCall?.[0]).toHaveLength(100);
    expect(mocks.publish.mock.lastCall?.[0][99]).toEqual({
      data: { subject: 'specChange', id: 'change_99' },
      opts: { id: 'change:change_99' }
    });
    expect(mocks.defer).toHaveBeenCalledExactlyOnceWith(25_000, {
      ...scanJob,
      cursor: 'change_99',
      paused: undefined
    });
    expect(mocks.commit).not.toHaveBeenCalled();
  });

  it('uses review eligibility for explicit backfills and leaves the hourly watermark intact', async () => {
    let job = { ...scanJob, kind: 'backfill' };

    await enqueueSecurityReviewSpecChangeBackfill({ since: previousDay, until: now });
    expect(mocks.add).toHaveBeenCalledExactlyOnceWith(job, {
      deduplication: { id: `backfill/${job.since}/${job.until}` }
    });

    await processPage(job);
    expect(mocks.findChanges).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            expect.objectContaining({
              toVersion: expect.objectContaining({
                OR: expect.arrayContaining([
                  {
                    providerDeploymentVersions: {
                      some: { defaultForDeployment: { some: { status: 'active' } } }
                    }
                  }
                ])
              })
            })
          ])
        })
      })
    );
    expect(mocks.commit).not.toHaveBeenCalled();
  });
});
