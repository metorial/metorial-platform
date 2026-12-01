import {
  db,
  Prisma,
  ResourceDeletionStepStage,
  ResourceDeletionStepStatus
} from '@metorial/db';
import { createQueue, QueueRetryError } from '@metorial/queue';
import { subMinutes } from 'date-fns';
import { getDeletionHandler, getOrderedDeletionHandlers } from '../definitions/handler';
import { getDeletionTarget } from '../lib/scope';

let MAX_ATTEMPTS = 8;
let STALE_RUNNING_MINUTES = 15;
let WAITING_POLL_MS = 60_000;
let NEXT_PAGE_DELAY_MS = 1_000;

let stageStatus = { purge: 'purging', finalize: 'finalizing' } as const;

export let resourceDeletionStepQueue = createQueue<{
  deletionId: string;
  stage: ResourceDeletionStepStage;
}>({
  name: 'rdel/step',
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

let enqueueStep = (deletionId: string, stage: ResourceDeletionStepStage, delay: number) =>
  resourceDeletionStepQueue.add({ deletionId, stage }, { delay });

let completeStage = async (deletionOid: bigint, stage: ResourceDeletionStepStage) => {
  if (stage === 'purge') {
    await db.resourceDeletion.updateMany({
      where: { oid: deletionOid, status: 'purging', purgedAt: null },
      data: { purgedAt: new Date() }
    });
    return;
  }

  await db.resourceDeletion.updateMany({
    where: { oid: deletionOid, status: 'finalizing' },
    data: { status: 'completed', completedAt: new Date(), nameSnapshot: null }
  });
};

export let resourceDeletionStepProcessor = resourceDeletionStepQueue.process(async data => {
  let deletion = await db.resourceDeletion.findUnique({ where: { id: data.deletionId } });
  if (!deletion) throw new QueueRetryError();
  if (deletion.status !== stageStatus[data.stage]) return;
  if (data.stage === 'purge' && deletion.purgedAt) return;

  let handlers = getOrderedDeletionHandlers({
    scope: deletion.resourceType,
    stage: data.stage
  });

  await db.resourceDeletionStep.createMany({
    data: handlers.map(handler => ({
      deletionOid: deletion.oid,
      handlerKey: handler.key,
      stage: data.stage,
      status: 'pending' as const
    })),
    skipDuplicates: true
  });

  let steps = await db.resourceDeletionStep.findMany({
    where: { deletionOid: deletion.oid, stage: data.stage }
  });
  let stepByKey = new Map(steps.map(step => [step.handlerKey, step]));

  let next = handlers
    .map(handler => stepByKey.get(handler.key)!)
    .find(step => step.status !== 'completed');

  if (!next) {
    await completeStage(deletion.oid, data.stage);
    return;
  }
  if (next.status === 'failed') return;

  let claimed = await db.resourceDeletionStep.updateMany({
    where: {
      oid: next.oid,
      OR: [
        { status: { in: ['pending', 'waiting'] } },
        { status: 'running', updatedAt: { lt: subMinutes(new Date(), STALE_RUNNING_MINUTES) } }
      ]
    },
    data: { status: 'running', attempts: { increment: 1 } }
  });
  if (!claimed.count) return;

  let handler = getDeletionHandler(next.handlerKey)!;

  let [organization, project, instance] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { oid: deletion.organizationOid } }),
    deletion.projectOid
      ? db.project.findUnique({ where: { oid: deletion.projectOid } })
      : null,
    deletion.instanceOid
      ? db.instance.findUnique({ where: { oid: deletion.instanceOid } })
      : null
  ]);

  try {
    getDeletionTarget(deletion);
    if (
      (project && project.organizationOid !== deletion.organizationOid) ||
      (instance && instance.organizationOid !== deletion.organizationOid)
    ) {
      throw new Error(
        `resource-deletion: deletion ${deletion.id} targets a resource outside its organization`
      );
    }

    let result = await handler.run({
      deletion,
      organization,
      project,
      instance,
      stage: data.stage,
      cursor: next.cursor
    });

    let status: ResourceDeletionStepStatus = result.hasMore
      ? 'pending'
      : result.waiting
        ? 'waiting'
        : 'completed';

    await db.resourceDeletionStep.update({
      where: { oid: next.oid },
      data: {
        status,
        cursor: result.hasMore && result.cursor ? result.cursor : Prisma.DbNull,
        deletedCount: { increment: BigInt(result.deleted ?? 0) },
        attempts: 0,
        lastError: null
      }
    });

    await enqueueStep(
      deletion.id,
      data.stage,
      status === 'waiting' ? WAITING_POLL_MS : NEXT_PAGE_DELAY_MS
    );
  } catch (error) {
    let attempts = next.attempts + 1;
    let failed = attempts >= MAX_ATTEMPTS;

    await db.resourceDeletionStep.update({
      where: { oid: next.oid },
      data: {
        status: failed ? 'failed' : 'pending',
        lastError: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      }
    });

    if (!failed) {
      await enqueueStep(deletion.id, data.stage, Math.min(30_000 * 2 ** attempts, 3_600_000));
    }
  }
});
