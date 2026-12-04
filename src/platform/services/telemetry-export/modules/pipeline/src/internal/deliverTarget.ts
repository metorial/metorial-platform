import { db, getId } from '@mtsrc/telemetry-export-db';
import {
  encodeRecords,
  sendBatches,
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

  let result = await db.target.updateMany({
    where: {
      oid: targetOid,
      OR: [{ deliveryLeaseUntil: null }, { deliveryLeaseUntil: { lt: now } }]
    },
    data: { deliveryLeaseUntil: new Date(now.getTime() + leaseMs) }
  });

  return result.count == 1;
};

let releaseLease = async (targetOid: bigint) => {
  await db.target.updateMany({
    where: { oid: targetOid },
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

let recordGap = async (target: LoadedTarget, firstAvailableSeq: bigint) => {
  let missedFromSeq = target.cursorSeq + 1n;
  let missedToSeq = firstAvailableSeq - 1n;

  await db.target.update({
    where: { oid: target.oid },
    data: { cursorSeq: missedToSeq }
  });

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

let deliverPass = async (target: LoadedTarget) => {
  let chunks = await loadPass(target);
  if (!chunks.length) return 'idle' as const;

  if (chunks[0]!.seq > target.cursorSeq + 1n) target = await recordGap(target, chunks[0]!.seq);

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

  let sendable = plan.batches.flat();
  let sentCount = 0;
  let completedSeq = target.cursorSeq;

  let commitProgress = async (lastSent: boolean) => {
    await db.target.update({
      where: { oid: target.oid },
      data: {
        cursorSeq: completedSeq,
        deliveredRecordCount: { increment: sentCount },
        droppedRecordCount: lastSent ? { increment: plan.oversized.length } : undefined,
        skipThroughSourceKey: lastSent && passedSkip ? null : undefined,
        lastDeliveredAt: sentCount ? new Date() : undefined,
        deliveryLeaseUntil: new Date(Date.now() + leaseMs)
      }
    });
  };

  try {
    await sendBatches({
      provider: target.destination.provider,
      config,
      batches: plan.batches,
      onBatchSent: async batch => {
        sentCount += batch.length;
        completedSeq = completedSeqAfter({
          lastSentIndex: sentCount - 1,
          entries: sendable.map((entry, index) => ({ seq: entry.meta.seq, index })),
          lastChunkSeq
        });
      }
    });
  } catch (caught) {
    let error = toDestinationError(caught);

    await commitProgress(false);
    await handleFailure(target, error, {
      fromSeq: target.cursorSeq + 1n,
      toSeq: lastChunkSeq,
      recordCount: sentCount,
      batchCount: plan.batches.length,
      durationMs: Date.now() - startedAt
    });

    return 'failed' as const;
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
    await db.target.update({
      where: { oid: target.oid },
      data: {
        consecutiveErrorCount: 0,
        failingSince: null,
        nextAttemptAt: null,
        lastErrorMessage: null,
        lastErrorCode: null
      }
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

  await db.target.update({
    where: { oid: target.oid },
    data: {
      consecutiveErrorCount,
      failingSince,
      lastErrorMessage: error.message,
      lastErrorCode: error.kind,
      lastErrorAt: now,
      isPausedDueToError: decision.action == 'pause',
      pausedAt: decision.action == 'pause' ? now : undefined,
      nextAttemptAt: decision.action == 'retry' ? decision.nextAttemptAt : null
    }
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

  if (!(await acquireLease(d.targetOid))) return 'leased';

  try {
    for (let pass = 0; pass < maxPassesPerRun; pass++) {
      target = await loadTarget(d.targetOid);
      if (!target || !isDeliverable(target, new Date())) return 'idle';

      let result = await deliverPass(target);
      if (result != 'delivered') return result;
    }

    return 'more';
  } finally {
    await releaseLease(d.targetOid);
  }
};
