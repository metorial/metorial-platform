import { db, getId, type Prisma } from '@mtsrc/telemetry-export-db';
import {
  encodeRecords,
  sendBatch,
  toDestinationError
} from '@mtsrc/telemetry-export-destinations';
import { destinationService, exportEventService } from '@mtsrc/telemetry-export-module-config';
import {
  compareSourceKeys,
  type ExportRecord,
  matchesSourceFilter
} from '@mtsrc/telemetry-export-spec';
import { decodeChunk } from '../lib/chunk';
import { decideFailure } from '../lib/failure';
import { completedSeqAfter } from '../lib/progress';

let leaseMs = 2 * 60_000;
let maxPassesPerRun = 10;
let maxChunksPerPass = 10;
let maxRecordsPerPass = 5_000;

export type DeliverTargetResult = 'idle' | 'leased' | 'more' | 'failed';

type LoadedTarget = NonNullable<Awaited<ReturnType<typeof loadTarget>>>;

type DeliveryLease = { targetOid: bigint; until: Date };

class DeliveryLeaseLostError extends Error {}

let loadTarget = (targetOid: bigint) =>
  db.target.findUnique({
    where: { oid: targetOid },
    include: { source: true, destination: true, organization: true }
  });

let isDeliverable = (target: LoadedTarget, now: Date) =>
  !target.isPausedDueToError &&
  target.source.status == 'active' &&
  target.destination.status == 'active' &&
  !target.destination.deletedAt &&
  (!target.nextAttemptAt || target.nextAttemptAt <= now);

let acquireLease = async (targetOid: bigint) => {
  let now = new Date();
  let until = new Date(now.getTime() + leaseMs);

  let result = await db.target.updateMany({
    where: {
      oid: targetOid,
      OR: [{ deliveryLeaseUntil: null }, { deliveryLeaseUntil: { lte: now } }]
    },
    data: { deliveryLeaseUntil: until }
  });

  return result.count == 1 ? { targetOid, until } : null;
};

let updateLeasedTarget = async (
  lease: DeliveryLease,
  data: Prisma.TargetUpdateManyMutationInput
) => {
  let result = await db.target.updateMany({
    where: {
      oid: lease.targetOid,
      deliveryLeaseUntil: { equals: lease.until, gt: new Date() }
    },
    data
  });
  if (result.count != 1) throw new DeliveryLeaseLostError();
};

let renewLease = async (lease: DeliveryLease) => {
  let until = new Date(Date.now() + leaseMs);
  await updateLeasedTarget(lease, { deliveryLeaseUntil: until });
  lease.until = until;
};

let releaseLease = async (lease: DeliveryLease) => {
  await db.target.updateMany({
    where: { oid: lease.targetOid, deliveryLeaseUntil: lease.until },
    data: { deliveryLeaseUntil: null }
  });
};

let loadPass = async (target: LoadedTarget) => {
  let chunks = [];
  let recordCount = 0;

  let candidates = await db.chunk.findMany({
    where: { sourceOid: target.sourceOid, seq: { gt: target.cursorSeq } },
    orderBy: { seq: 'asc' },
    take: maxChunksPerPass
  });

  for (let chunk of candidates) {
    if (chunks.length && recordCount + chunk.recordCount > maxRecordsPerPass) break;

    chunks.push(chunk);
    recordCount += chunk.recordCount;
  }

  return chunks;
};

let recordGap = async (
  target: LoadedTarget,
  firstAvailableSeq: bigint,
  lease: DeliveryLease
) => {
  let missedFromSeq = target.cursorSeq + 1n;
  let missedToSeq = firstAvailableSeq - 1n;

  await updateLeasedTarget(lease, { cursorSeq: missedToSeq });

  await exportEventService.record({
    organizationOid: target.organizationOid,
    destinationOid: target.destinationOid,
    targetOid: target.oid,
    type: 'gap',
    message: `Records were removed before they could be delivered, so ${
      missedToSeq - missedFromSeq + 1n
    } batch(es) were skipped.`,
    details: { fromSeq: missedFromSeq.toString(), toSeq: missedToSeq.toString() }
  });

  return { ...target, cursorSeq: missedToSeq };
};

let deliverPass = async (target: LoadedTarget, lease: DeliveryLease) => {
  let chunks = await loadPass(target);
  if (!chunks.length) return 'idle' as const;

  if (chunks[0]!.seq > target.cursorSeq + 1n) {
    target = await recordGap(target, chunks[0]!.seq, lease);
  }

  let skipThrough = target.skipThroughSourceKey;
  let lastChunkSeq = chunks[chunks.length - 1]!.seq;

  let selected: { record: ExportRecord; meta: { seq: bigint } }[] = [];
  for (let chunk of chunks) {
    for (let record of decodeChunk(chunk.data)) {
      if (skipThrough && compareSourceKeys(record.sourceKey, skipThrough) <= 0) continue;
      if (!matchesSourceFilter(record, target.source.filter)) continue;

      selected.push({ record, meta: { seq: chunk.seq } });
    }
  }

  let passedSkip =
    !skipThrough ||
    chunks.some(chunk => compareSourceKeys(chunk.lastSourceKey, skipThrough!) > 0);

  let startedAt = Date.now();
  let config = await destinationService.readConfig({
    organization: target.organization,
    destination: target.destination
  });

  let plan = encodeRecords({
    provider: target.destination.provider,
    config,
    records: selected
  });

  let positions = plan.batches.flat().map((entry, index) => ({ seq: entry.meta.seq, index }));
  let sentCount = 0;
  let completedSeq = target.cursorSeq;

  let commitProgress = async (lastSent: boolean) => {
    await updateLeasedTarget(lease, {
      cursorSeq: completedSeq,
      deliveredRecordCount: { increment: sentCount },
      droppedRecordCount: lastSent ? { increment: plan.oversized.length } : undefined,
      skipThroughSourceKey: lastSent && passedSkip ? null : undefined,
      lastDeliveredAt: sentCount ? new Date() : undefined
    });
  };

  for (let batch of plan.batches) {
    await renewLease(lease);

    try {
      await sendBatch({ provider: target.destination.provider, config, batch });
    } catch (caught) {
      await commitProgress(false);
      await handleFailure(target, lease, toDestinationError(caught), {
        fromSeq: target.cursorSeq + 1n,
        toSeq: lastChunkSeq,
        recordCount: sentCount,
        batchCount: plan.batches.length,
        durationMs: Date.now() - startedAt
      });

      return 'failed' as const;
    }

    sentCount += batch.length;
    completedSeq = completedSeqAfter({
      lastSentIndex: sentCount - 1,
      entries: positions,
      lastChunkSeq
    });
  }

  completedSeq = lastChunkSeq;
  await commitProgress(true);

  if (sentCount || plan.oversized.length) {
    await db.deliveryRun.create({
      data: {
        ...getId('deliveryRun'),
        targetOid: target.oid,
        status: 'succeeded',
        fromSeq: chunks[0]!.seq,
        toSeq: lastChunkSeq,
        recordCount: sentCount,
        droppedCount: plan.oversized.length,
        batchCount: plan.batches.length,
        durationMs: Date.now() - startedAt
      }
    });
  }

  if (target.consecutiveErrorCount > 0 || target.failingSince) {
    await updateLeasedTarget(lease, {
      consecutiveErrorCount: 0,
      failingSince: null,
      nextAttemptAt: null,
      lastErrorMessage: null,
      lastErrorCode: null
    });

    await exportEventService.record({
      organizationOid: target.organizationOid,
      destinationOid: target.destinationOid,
      targetOid: target.oid,
      type: 'delivery_recovered'
    });
  }

  return 'delivered' as const;
};

let handleFailure = async (
  target: LoadedTarget,
  lease: DeliveryLease,
  error: ReturnType<typeof toDestinationError>,
  run: {
    fromSeq: bigint;
    toSeq: bigint;
    recordCount: number;
    batchCount: number;
    durationMs: number;
  }
) => {
  let now = new Date();
  let consecutiveErrorCount = target.consecutiveErrorCount + 1;
  let failingSince = target.failingSince ?? now;

  let decision = decideFailure({
    kind: error.kind,
    consecutiveErrorCount,
    failingSince,
    retryAfterMs: error.retryAfterMs,
    now
  });

  await updateLeasedTarget(lease, {
    consecutiveErrorCount,
    failingSince,
    lastErrorMessage: error.message,
    lastErrorCode: error.kind,
    lastErrorAt: now,
    isPausedDueToError: decision.action == 'pause',
    pausedAt: decision.action == 'pause' ? now : undefined,
    nextAttemptAt: decision.action == 'retry' ? decision.nextAttemptAt : null
  });

  await db.deliveryRun.create({
    data: {
      ...getId('deliveryRun'),
      targetOid: target.oid,
      status: 'failed',
      fromSeq: run.fromSeq,
      toSeq: run.toSeq,
      recordCount: run.recordCount,
      batchCount: run.batchCount,
      durationMs: run.durationMs,
      httpStatusCode: error.details.httpStatusCode,
      errorMessage: error.message
    }
  });

  let details = {
    kind: error.kind,
    ...error.details,
    consecutiveErrorCount,
    nextAttemptAt: decision.action == 'retry' ? decision.nextAttemptAt.toISOString() : null
  };

  if (target.consecutiveErrorCount == 0) {
    await exportEventService.record({
      organizationOid: target.organizationOid,
      destinationOid: target.destinationOid,
      targetOid: target.oid,
      type: 'delivery_error',
      message: error.message,
      details
    });
  }

  if (decision.action == 'pause') {
    await exportEventService.record({
      organizationOid: target.organizationOid,
      destinationOid: target.destinationOid,
      targetOid: target.oid,
      type: 'delivery_paused',
      message: error.message,
      details
    });
  }
};

export let deliverTarget = async (d: { targetOid: bigint }): Promise<DeliverTargetResult> => {
  let target = await loadTarget(d.targetOid);
  if (!target || !isDeliverable(target, new Date())) return 'idle';

  let lease = await acquireLease(d.targetOid);
  if (!lease) return 'leased';

  try {
    for (let pass = 0; pass < maxPassesPerRun; pass++) {
      target = await loadTarget(d.targetOid);
      if (!target || !isDeliverable(target, new Date())) return 'idle';

      let result = await deliverPass(target, lease);
      if (result != 'delivered') return result;
    }

    return 'more';
  } catch (error) {
    if (error instanceof DeliveryLeaseLostError) return 'leased';
    throw error;
  } finally {
    await releaseLease(lease);
  }
};
