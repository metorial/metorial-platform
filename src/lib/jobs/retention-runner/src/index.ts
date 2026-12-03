import { createCron } from '@lowerdeck/cron';
import {
  combineQueueProcessors,
  createQueue,
  dailyPacedDelay,
  type BullMqQueueOptions
} from '@lowerdeck/queue';
import { subDays } from 'date-fns';

export let RETENTION_BATCH_SIZE = 500;

export let getRetentionCutoffDate = (logRetentionInDays: number) =>
  subDays(new Date(), Math.max(logRetentionInDays, 0));

export let retentionPhaseBatch = async <Record>(d: {
  cursor?: string;
  findMany: (cursor?: string) => Promise<Record[]>;
  getCursor?: (record: Record) => string;
  filter?: (records: Record[]) => Record[] | Promise<Record[]>;
  batchSize?: number;
  beforeDelete?: (records: Record[]) => Promise<void>;
  deleteMany: (records: Record[]) => Promise<unknown>;
}): Promise<RetentionPhaseResult & { deleted: number }> => {
  let batchSize = d.batchSize ?? RETENTION_BATCH_SIZE;

  let records = await d.findMany(d.cursor);
  if (records.length === 0) return { deleted: 0, hasMore: false };

  let deletable = d.filter ? await d.filter(records) : records;

  if (deletable.length > 0) {
    if (d.beforeDelete) await d.beforeDelete(deletable);
    await d.deleteMany(deletable);
  }

  let isFullPage = records.length === batchSize;

  if (d.getCursor) {
    return {
      deleted: deletable.length,
      hasMore: isFullPage,
      cursor: d.getCursor(records[records.length - 1]!)
    };
  }

  // Without a cursor the next batch re-reads whatever this one skipped, so a page that
  // deleted nothing would loop on the same rows forever.
  return { deleted: deletable.length, hasMore: isFullPage && deletable.length > 0 };
};

export interface RetentionPhaseResult {
  hasMore: boolean;
  cursor?: string;
}

export let createRetentionRunner = <TenantContext>(d: {
  name: string;
  cron?: string;
  redisUrl: string;

  listTenants: (args: { cursor?: string; take: number }) => Promise<{ id: string }[]>;
  getTenant: (tenantId: string) => Promise<TenantContext | null>;
  phases: Record<
    string,
    (tenant: TenantContext, cursor?: string) => Promise<RetentionPhaseResult>
  >;

  tenantWorkerOpts?: { concurrency: number; limiter?: { max: number; duration: number } };
  phaseWorkerOpts?: { concurrency: number; limiter?: { max: number; duration: number } };
}) => {
  let phaseNames = Object.keys(d.phases);

  let searchQueue = createQueue<{ cursor?: string }>({
    name: `${d.name}/search`,
    redisUrl: d.redisUrl,
    workerOpts: { concurrency: 1 }
  });

  let tenantQueue = createQueue<{ tenantId: string }>({
    name: `${d.name}/tenant`,
    redisUrl: d.redisUrl,
    workerOpts: d.tenantWorkerOpts ?? { concurrency: 2, limiter: { max: 2, duration: 1000 } }
  });

  let phaseQueue = createQueue<{ tenantId: string; phase: string; cursor?: string }>({
    name: `${d.name}/phase`,
    redisUrl: d.redisUrl,
    workerOpts: d.phaseWorkerOpts ?? { concurrency: 5, limiter: { max: 10, duration: 1000 } }
  });

  let cron = createCron(
    { name: `${d.name}/cron`, cron: d.cron ?? '0 0 * * *', redisUrl: d.redisUrl },
    async () => {
      await searchQueue.add({}, { id: 'search' });
    }
  );

  let searchProcessor = searchQueue.process(async data => {
    let tenants = await d.listTenants({ cursor: data.cursor, take: RETENTION_BATCH_SIZE });
    if (tenants.length === 0) return;

    await tenantQueue.addManyWithOps(
      tenants.map(tenant => ({ data: { tenantId: tenant.id }, opts: { id: tenant.id } }))
    );

    if (tenants.length === RETENTION_BATCH_SIZE) {
      await searchQueue.add({ cursor: tenants[tenants.length - 1]!.id }, dailyPacedDelay());
    }
  });

  let tenantProcessor = tenantQueue.process(async data => {
    let tenant = await d.getTenant(data.tenantId);
    if (!tenant) return;

    await phaseQueue.addManyWithOps(
      phaseNames.map((phase, index) => ({
        data: { tenantId: data.tenantId, phase },
        opts: { id: `${data.tenantId}:${phase}`, delay: index * 1_000 }
      }))
    );
  });

  let phaseProcessor = phaseQueue.process(async data => {
    let phase = d.phases[data.phase];
    if (!phase) return;

    let tenant = await d.getTenant(data.tenantId);
    if (!tenant) return;

    let { hasMore, cursor } = await phase(tenant, data.cursor);
    if (hasMore) {
      await phaseQueue.add(
        { tenantId: data.tenantId, phase: data.phase, cursor },
        dailyPacedDelay()
      );
    }
  });

  return {
    cron,
    searchQueue,
    tenantQueue,
    phaseQueue,
    searchProcessor,
    tenantProcessor,
    phaseProcessor,
    processors: combineQueueProcessors([
      cron,
      searchProcessor,
      tenantProcessor,
      phaseProcessor
    ])
  };
};

export interface PhasedJobPhase<Subject> {
  name: string;
  run: (subject: Subject, cursor?: string) => Promise<RetentionPhaseResult>;
}

export let createPhasedJob = <Subject>(d: {
  name: string;
  redisUrl: string;

  getSubject: (subjectId: string) => Promise<Subject | null>;
  phases: PhasedJobPhase<Subject>[];
  onComplete?: (subject: Subject) => Promise<void>;

  workerOpts?: { concurrency: number; limiter?: { max: number; duration: number } };
  nextPageDelay?: () => { delay: number };
}) => {
  let nextPageDelay = d.nextPageDelay ?? dailyPacedDelay;

  let phaseQueue = createQueue<{ subjectId: string; phaseIndex: number; cursor?: string }>({
    name: `${d.name}/phase`,
    redisUrl: d.redisUrl,
    workerOpts: d.workerOpts ?? { concurrency: 5, limiter: { max: 10, duration: 1000 } }
  });

  let start = async (
    subjectId: string,
    options?: Pick<BullMqQueueOptions, 'deduplication'>
  ) => {
    await phaseQueue.add(
      { subjectId, phaseIndex: 0 },
      { ...options, id: `${subjectId}:start` }
    );
  };

  let processor = phaseQueue.process(async data => {
    let subject = await d.getSubject(data.subjectId);
    if (!subject) return;

    let phase = d.phases[data.phaseIndex];
    if (!phase) {
      if (d.onComplete) await d.onComplete(subject);
      return;
    }

    let { hasMore, cursor } = await phase.run(subject, data.cursor);

    if (hasMore) {
      await phaseQueue.add(
        { subjectId: data.subjectId, phaseIndex: data.phaseIndex, cursor },
        nextPageDelay()
      );
      return;
    }

    await phaseQueue.add(
      { subjectId: data.subjectId, phaseIndex: data.phaseIndex + 1 },
      { id: `${data.subjectId}:${data.phaseIndex + 1}` }
    );
  });

  return { start, phaseQueue, processor };
};
