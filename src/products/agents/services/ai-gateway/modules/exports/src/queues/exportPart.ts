import { randomBytes } from 'node:crypto';
import { isServiceError } from '@lowerdeck/error';
import { createQueue } from '@lowerdeck/queue';
import {
  db,
  type GatewayExport,
  type Instance,
  type Organization
} from '@mtsrc/ai-gateway-db';
import {
  inferenceLogExportService,
  inferenceLogService,
  maxExportContentPageSize,
  maxExportPageSize
} from '@mtsrc/ai-gateway-module-logs';
import {
  exportMaxBytes,
  exportMaxRows,
  exportMimeTypes,
  usageTimelineGroupBys,
  type ExportFormat,
  type ExportInterval,
  type UsageFilter,
  type UsageGroupBy,
  type UsageTimelineGroupBy
} from '@mtsrc/ai-gateway-spec';
import {
  breakdownCsvColumns,
  breakdownRowToRecord,
  csvLine,
  logCsvColumns,
  logLines,
  recordLines,
  timelineCsvColumns,
  timelineRowToRecord,
  truncationLine
} from '../lib/encode';
import { env } from '../env';
import {
  deleteExportObjects,
  exportCarryKey,
  ExportUploadNotFoundError,
  getExportStore,
  type ExportStore
} from '../lib/store';

export let exportLeaseMs = 2 * 60_000;
// Every part but the last has exactly this size, which meets every provider's multipart rules,
// including those that require equal part sizes.
export let exportPartBytes = 50 * 1024 * 1024;
// A carry is the tail of the rows that crossed the part boundary. Stored bodies fit in one MongoDB
// document (16 MB), so a normal tail stays on the export row; only an exceptional one leaves it.
let inlineCarryBytes = 32 * 1024 * 1024;
let exportMaxAttempts = 5;
let breakdownRowLimit = 100;

export type ExportPartOutcome =
  | { outcome: 'busy' | 'completed' | 'failed' | 'lost' }
  | { outcome: 'continue'; nextPart: number };

type ClaimedExport = GatewayExport & { instance: Instance & { organization: Organization } };

type ReadResult = {
  chunks: Buffer[];
  rows: number;
  cursor: string | null;
  readComplete: boolean;
  truncated: boolean;
};

let activeStatuses = ['queued', 'running'] as const;

let leaseUntil = () => new Date(Date.now() + exportLeaseMs);

let claim = async (exportId: string, owner: string) =>
  (
    await db.gatewayExport.updateMany({
      where: {
        id: exportId,
        status: { in: [...activeStatuses] },
        OR: [{ leaseExpiresAt: null }, { leaseExpiresAt: { lt: new Date() } }]
      },
      data: {
        status: 'running',
        leaseOwner: owner,
        leaseExpiresAt: leaseUntil(),
        attempts: { increment: 1 }
      }
    })
  ).count == 1;

let guarded = (exportId: string, owner: string) => ({
  id: exportId,
  leaseOwner: owner,
  status: 'running' as const
});

let release = async (exportId: string, owner: string) => {
  await db.gatewayExport.updateMany({
    where: { id: exportId, leaseOwner: owner },
    data: { leaseOwner: null, leaseExpiresAt: null }
  });
};

let fail = async (record: GatewayExport, owner: string, error: string, store: ExportStore) => {
  let failed = await db.gatewayExport.updateMany({
    where: guarded(record.id, owner),
    data: { status: 'failed', error, leaseOwner: null, leaseExpiresAt: null }
  });
  if (!failed.count) return;

  await deleteExportObjects(store, record).catch(() => {});
  await db.gatewayExport.updateMany({
    where: { id: record.id, status: 'failed' },
    data: { uploadId: null, carry: null, carryKey: null }
  });
};

let errorMessageOf = (error: unknown) => {
  if (isServiceError(error)) return error.data.message;
  return error instanceof Error ? error.message : String(error);
};

let usageFilterOf = (record: GatewayExport): UsageFilter => ({
  ...record.filter,
  from: record.rangeFrom,
  to: record.rangeTo
});

let isTimelineGroupBy = (groupBy: UsageGroupBy): groupBy is UsageTimelineGroupBy =>
  (usageTimelineGroupBys as readonly UsageGroupBy[]).includes(groupBy);

let readUsage = async (record: ClaimedExport): Promise<ReadResult> => {
  let format = record.format as ExportFormat;
  let groupBy = (record.groupBy ?? undefined) as UsageGroupBy | undefined;
  let interval = (record.interval ?? undefined) as ExportInterval | undefined;
  let filter = usageFilterOf(record);

  if (interval) {
    let timeline = await inferenceLogService.usageTimeline({
      instance: record.instance,
      filter,
      interval,
      groupBy: groupBy && isTimelineGroupBy(groupBy) ? groupBy : undefined
    });
    let labels = new Map(timeline.keys.map(entry => [entry.key, entry.label]));

    let records = timeline.buckets.flatMap(bucket =>
      groupBy
        ? Object.entries(bucket.series).map(([key, usage]) =>
            timelineRowToRecord({
              start: bucket.start,
              key,
              label: labels.get(key) ?? null,
              usage
            })
          )
        : [
            timelineRowToRecord({
              start: bucket.start,
              key: null,
              label: null,
              usage: bucket.total
            })
          ]
    );

    return {
      chunks: [
        Buffer.from(
          recordLines({ format, columns: timelineCsvColumns, records, header: true })
        )
      ],
      rows: records.length,
      cursor: null,
      readComplete: true,
      truncated: false
    };
  }

  let breakdown = await inferenceLogService.usageBreakdown({
    instance: record.instance,
    filter,
    groupBy,
    limit: groupBy ? breakdownRowLimit : undefined
  });

  let rows = groupBy
    ? [...breakdown.rows, ...(breakdown.other ? [{ ...breakdown.other, label: null }] : [])]
    : [{ ...breakdown.total, label: null }];
  let records = rows.map(({ label, ...row }) => breakdownRowToRecord(row, label));

  return {
    chunks: [
      Buffer.from(recordLines({ format, columns: breakdownCsvColumns, records, header: true }))
    ],
    rows: records.length,
    cursor: null,
    readComplete: true,
    truncated: false
  };
};

// Reads log pages from the saved cursor until the carry and the new rows fill a part, or the logs
// run out.
let readLogs = async (d: {
  record: ClaimedExport;
  owner: string;
  partBytes: number;
  maxRows: number;
  carryBytes: number;
}): Promise<ReadResult> => {
  let { record } = d;
  let format = record.format as ExportFormat;
  let pageSize = record.includeContent ? maxExportContentPageSize : maxExportPageSize;

  let chunks: Buffer[] = [];
  let size = d.carryBytes;
  let rows = 0;
  let cursor = record.cursor;

  if (format == 'csv' && !record.parts.length) {
    let header = Buffer.from(csvLine(logCsvColumns));
    chunks.push(header);
    size += header.length;
  }

  while (size < d.partBytes) {
    let page = await inferenceLogExportService.exportPage({
      organizationId: record.instance.organization.id,
      instanceId: record.instance.id,
      instanceOid: record.instance.oid,
      filter: usageFilterOf(record),
      includeContent: record.includeContent,
      cursor: cursor ?? undefined,
      limit: Math.min(pageSize, d.maxRows - Number(record.rows) - rows),
      maxBytes: d.partBytes - size
    });

    let chunk = Buffer.from(
      logLines({
        format,
        logs: page.items,
        tokenNames: page.tokenNames,
        consumers: page.consumers,
        header: false
      })
    );
    chunks.push(chunk);
    size += chunk.length;
    rows += page.items.length;

    if (!page.nextCursor) {
      return { chunks, rows, cursor, readComplete: true, truncated: false };
    }
    cursor = page.nextCursor;

    let totalRows = Number(record.rows) + rows;
    if (totalRows >= d.maxRows || Number(record.bytes) + size >= exportMaxBytes) {
      chunks.push(Buffer.from(truncationLine({ format, rows: totalRows })));
      return { chunks, rows, cursor, readComplete: true, truncated: true };
    }

    await db.gatewayExport.updateMany({
      where: guarded(record.id, d.owner),
      data: { leaseExpiresAt: leaseUntil() }
    });
  }

  return { chunks, rows, cursor, readComplete: false, truncated: false };
};

let loadCarry = async (record: GatewayExport, store: ExportStore) => {
  if (record.carry) return Buffer.from(record.carry);
  if (record.carryKey) return await store.get(record.carryKey);
  return Buffer.alloc(0);
};

let saveCarry = async (d: {
  record: GatewayExport;
  store: ExportStore;
  part: number;
  data: Buffer;
  inlineBytes: number;
}) => {
  if (d.data.length <= d.inlineBytes) {
    return { carry: d.data.length ? Buffer.from(d.data) : null, carryKey: null };
  }

  let carryKey = exportCarryKey(d.record.objectKey, d.part);
  await d.store.put(carryKey, d.data, { contentType: 'application/octet-stream' });
  return { carry: null, carryKey };
};

export type ExportPartOptions = {
  exportId: string;
  store: ExportStore;
  partBytes?: number;
  maxRows?: number;
  inlineCarryBytes?: number;
  // Test hook: throwing here simulates a worker dying between a step and its checkpoint.
  onStep?: (
    step: 'uploadStarted' | 'partUploaded' | 'carrySaved',
    d: { part?: number }
  ) => Promise<void> | void;
};

let runClaimed = async (
  options: ExportPartOptions,
  owner: string
): Promise<ExportPartOutcome> => {
  let { store } = options;

  let record = await db.gatewayExport.findUniqueOrThrow({
    where: { id: options.exportId },
    include: { instance: { include: { organization: true } } }
  });

  if (record.attempts > exportMaxAttempts) {
    await fail(
      record,
      owner,
      `The export made no progress in ${exportMaxAttempts} attempts.`,
      store
    );
    return { outcome: 'failed' };
  }

  let carry = await loadCarry(record, store);
  if (!carry) {
    await fail(record, owner, 'The data buffered for the next part was lost.', store);
    return { outcome: 'failed' };
  }

  let partBytes = options.partBytes ?? exportPartBytes;

  let read: ReadResult;
  try {
    read = record.readComplete
      ? {
          chunks: [],
          rows: 0,
          cursor: record.cursor,
          readComplete: true,
          truncated: record.truncated
        }
      : record.kind == 'usage'
        ? await readUsage(record)
        : await readLogs({
            record,
            owner,
            partBytes,
            maxRows: options.maxRows ?? exportMaxRows,
            carryBytes: carry.length
          });
  } catch (error) {
    if (!isServiceError(error)) throw error;
    await fail(record, owner, errorMessageOf(error), store);
    return { outcome: 'failed' };
  }

  let data = Buffer.concat([carry, ...read.chunks]);
  let body = data.subarray(0, partBytes);
  let rest = data.subarray(partBytes);
  let done = read.readComplete && !rest.length;

  let contentType = exportMimeTypes[record.format as ExportFormat];
  let parts = [...record.parts];
  let uploadId = record.uploadId;

  // Parts cannot be empty, so an export that turned out empty is written in one put.
  if (!data.length && !parts.length) {
    if (uploadId) await store.abort(record.objectKey, uploadId).catch(() => {});
    await store.put(record.objectKey, data, { contentType });

    let completed = await db.gatewayExport.updateMany({
      where: guarded(record.id, owner),
      data: {
        status: 'completed',
        uploadId: null,
        completedAt: new Date(),
        leaseOwner: null,
        leaseExpiresAt: null
      }
    });
    return { outcome: completed.count ? 'completed' : 'lost' };
  }

  if (body.length) {
    if (!uploadId) {
      uploadId = await store.start(record.objectKey, { contentType });
      await options.onStep?.('uploadStarted', {});

      let saved = await db.gatewayExport.updateMany({
        where: guarded(record.id, owner),
        data: { uploadId }
      });
      if (!saved.count) {
        await store.abort(record.objectKey, uploadId).catch(() => {});
        return { outcome: 'lost' };
      }
    }

    let number = parts.length + 1;
    let uploaded = await store.uploadPart(record.objectKey, uploadId, number, body);
    await options.onStep?.('partUploaded', { part: number });

    let nextCarry = await saveCarry({
      record,
      store,
      part: number + 1,
      data: rest,
      inlineBytes: options.inlineCarryBytes ?? inlineCarryBytes
    });
    await options.onStep?.('carrySaved', { part: number + 1 });

    let receipt = { number, etag: uploaded.etag, size: uploaded.size, rows: read.rows };
    let committed = await db.gatewayExport.updateMany({
      where: guarded(record.id, owner),
      data: {
        parts: [...parts, receipt],
        cursor: read.cursor,
        ...nextCarry,
        readComplete: read.readComplete,
        rows: { increment: read.rows },
        bytes: { increment: uploaded.size },
        truncated: read.truncated,
        attempts: 0,
        leaseExpiresAt: leaseUntil()
      }
    });
    if (!committed.count) return { outcome: 'lost' };

    parts.push(receipt);
    if (record.carryKey) await store.delete(record.carryKey).catch(() => {});
  }

  if (!done) {
    await release(record.id, owner);
    return { outcome: 'continue', nextPart: parts.length + 1 };
  }

  let expectedSize = parts.reduce((total, part) => total + part.size, 0);
  try {
    await store.complete(
      record.objectKey,
      uploadId!,
      parts.map(part => ({ part: part.number, etag: part.etag }))
    );
  } catch (error) {
    if (!(error instanceof ExportUploadNotFoundError)) throw error;

    // An earlier attempt may have completed the upload before it could record that.
    let head = await store.head(record.objectKey);
    if (head?.size != expectedSize) {
      await fail(record, owner, 'The upload was lost before it could be completed.', store);
      return { outcome: 'failed' };
    }
  }

  let completed = await db.gatewayExport.updateMany({
    where: guarded(record.id, owner),
    data: {
      status: 'completed',
      uploadId: null,
      completedAt: new Date(),
      leaseOwner: null,
      leaseExpiresAt: null
    }
  });

  return { outcome: completed.count ? 'completed' : 'lost' };
};

// Each run writes at most one part of the export's multipart upload: the previous run's carry plus
// new rows, cut at exactly `partBytes`, with the bytes past the cut carried into the next run. A
// part and its carry are recorded together, and every write to the export row is guarded by the
// lease, so a worker that lost it changes nothing and a retry rebuilds the same part.
export let runExportPart = async (options: ExportPartOptions): Promise<ExportPartOutcome> => {
  let owner = randomBytes(12).toString('hex');
  if (!(await claim(options.exportId, owner))) return { outcome: 'busy' };

  try {
    return await runClaimed(options, owner);
  } catch (error) {
    await release(options.exportId, owner);
    throw error;
  }
};

export let exportPartQueue = createQueue<{ exportId: string; part: number }>({
  name: 'aig/export/part',
  redisUrl: env.service.REDIS_URL,
  // Each job holds a whole part in memory.
  workerOpts: { concurrency: 1 }
});

export let exportPartProcessor = exportPartQueue.process(async data => {
  let store = getExportStore();
  if (!store) return;

  let result = await runExportPart({ exportId: data.exportId, store });
  if (result.outcome != 'continue') return;

  await exportPartQueue.add(
    { exportId: data.exportId, part: result.nextPart },
    { id: `${data.exportId}:${result.nextPart}` }
  );
});
