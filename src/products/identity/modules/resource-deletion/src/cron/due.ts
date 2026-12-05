import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import { resourceDeletionStepQueue } from '../queues/step';

let BATCH_SIZE = 500;

let dueCron = createCron({ name: 'rdel/due', cron: '*/5 * * * *' }, async () => {
  await dueQueue.add({}, { id: 'due' });
});

let dueQueue = createQueue<{}>({
  name: 'rdel/due',
  workerOpts: { concurrency: 1 }
});

let startDueStage = async (d: {
  from: 'scheduled' | 'purging';
  to: 'purging' | 'finalizing';
  where: Record<string, unknown>;
}) => {
  let now = new Date();

  let deletions = await db.resourceDeletion.findMany({
    where: { status: d.from, ...d.where },
    orderBy: { oid: 'asc' },
    take: BATCH_SIZE,
    select: { oid: true, id: true }
  });

  for (let deletion of deletions) {
    let moved = await db.resourceDeletion.updateMany({
      where: { oid: deletion.oid, status: d.from },
      data:
        d.to === 'purging'
          ? { status: 'purging', purgeStartedAt: now }
          : { status: 'finalizing' }
    });
    if (!moved.count) continue;

    await resourceDeletionStepQueue.add({
      deletionId: deletion.id,
      stage: d.to === 'purging' ? 'purge' : 'finalize'
    });
  }
};

// Re-kicks every running deletion so a lost job or a crashed worker never strands one. The step
// processor claims steps in the database, so a duplicate job is a no-op.
let resumeRunning = async () => {
  let cursor: bigint | undefined;

  while (true) {
    let deletions = await db.resourceDeletion.findMany({
      where: {
        OR: [{ status: 'purging', purgedAt: null }, { status: 'finalizing' }],
        oid: cursor ? { gt: cursor } : undefined
      },
      orderBy: { oid: 'asc' },
      take: BATCH_SIZE,
      select: { oid: true, id: true, status: true }
    });
    if (!deletions.length) return;

    await resourceDeletionStepQueue.addManyWithOps(
      deletions.map(deletion => {
        let stage =
          deletion.status === 'finalizing' ? ('finalize' as const) : ('purge' as const);
        return {
          data: { deletionId: deletion.id, stage },
          opts: { id: `${deletion.id}:${stage}:resume` }
        };
      })
    );

    if (deletions.length < BATCH_SIZE) return;
    cursor = deletions[deletions.length - 1]!.oid;
  }
};

let dueQueueProcessor = dueQueue.process(async () => {
  let now = new Date();

  await startDueStage({
    from: 'scheduled',
    to: 'purging',
    where: { scheduledFor: { lte: now } }
  });

  await startDueStage({
    from: 'purging',
    to: 'finalizing',
    where: { purgedAt: { not: null }, finalizeAfter: { lte: now } }
  });

  await resumeRunning();
});

export let resourceDeletionDueProcessors = combineQueueProcessors([
  dueCron,
  dueQueueProcessor
]);
