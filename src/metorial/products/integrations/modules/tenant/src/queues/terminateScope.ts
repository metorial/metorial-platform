import { createQueue } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { env } from '../env';

let TERMINATE_SCOPE_BATCH_SIZE = 500;

export type TerminateScopeInput =
  { organizationId: string } | { projectId: string } | { instanceId: string };

type ScopeFilter = { tenantOid: { in: bigint[] } } | { environmentOid: { in: bigint[] } };

let resolveScopeFilter = async (input: TerminateScopeInput): Promise<ScopeFilter | null> => {
  if ('instanceId' in input) {
    let instance = await db.instance.findUnique({
      where: { id: input.instanceId },
      select: { environmentOid: true }
    });
    return instance ? { environmentOid: { in: [instance.environmentOid] } } : null;
  }

  let projects = await db.project.findMany({
    where:
      'projectId' in input
        ? { id: input.projectId }
        : { organization: { id: input.organizationId } },
    select: { tenantOid: true }
  });
  if (!projects.length) return null;

  return { tenantOid: { in: projects.map(project => project.tenantOid) } };
};

let terminateScopeQueue = createQueue<TerminateScopeInput>({
  name: 'sub/ten/terminate',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 2 }
});

export let terminateTenantScope = async (input: TerminateScopeInput) => {
  await terminateScopeQueue.add(input);
};

export let terminateScopeQueueProcessor = terminateScopeQueue.process(async input => {
  let scope = await resolveScopeFilter(input);
  if (!scope) return;

  let now = new Date();
  let hasMore = false;

  let connections = await db.sessionConnection.findMany({
    where: { ...scope, state: 'connected' },
    select: { oid: true },
    take: TERMINATE_SCOPE_BATCH_SIZE
  });
  if (connections.length) {
    await db.sessionConnection.updateMany({
      where: { oid: { in: connections.map(c => c.oid) } },
      data: { state: 'disconnected', disconnectedAt: now }
    });
  }
  hasMore ||= connections.length === TERMINATE_SCOPE_BATCH_SIZE;

  let sessions = await db.session.findMany({
    where: { ...scope, connectionState: 'connected' },
    select: { oid: true },
    take: TERMINATE_SCOPE_BATCH_SIZE
  });
  if (sessions.length) {
    await db.session.updateMany({
      where: { oid: { in: sessions.map(s => s.oid) } },
      data: { connectionState: 'disconnected', lastActiveAt: now }
    });
  }
  hasMore ||= sessions.length === TERMINATE_SCOPE_BATCH_SIZE;

  let runs = await db.providerRun.findMany({
    where: { ...scope, status: 'running' },
    select: { oid: true },
    take: TERMINATE_SCOPE_BATCH_SIZE
  });
  if (runs.length) {
    await db.providerRun.updateMany({
      where: { oid: { in: runs.map(r => r.oid) } },
      data: { status: 'stopped', completedAt: now }
    });
  }
  hasMore ||= runs.length === TERMINATE_SCOPE_BATCH_SIZE;

  if (hasMore) await terminateScopeQueue.add(input, { delay: 250 });
});
