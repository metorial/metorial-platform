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
import { ExportUploadNotFoundError, getExportStore, type ExportStore } from '../lib/store';

export let exportLeaseMs = 2 * 60_000;
export let exportPartBytes = 16 * 1024 * 1024;
let exportMaxAttempts = 5;
let breakdownRowLimit = 100;

export type ExportPartOutcome =
  | { outcome: 'busy' | 'completed' | 'failed' | 'lost' }
  | { outcome: 'continue'; nextPart: number };

type ClaimedExport = GatewayExport & { instance: Instance & { organization: Organization } };

type PartContent = {
  text: string;
  rows: number;
  cursor: string | null;
  done: boolean;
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
  if (!failed.count || !record.uploadId) return;

  await store.abort(record.objectKey, record.uploadId).catch(() => {});
  await db.gatewayExport.updateMany({
    where: { id: record.id, status: 'failed' },
    data: { uploadId: null }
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

let readUsage = async (record: ClaimedExport): Promise<PartContent> => {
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
      text: recordLines({ format, columns: timelineCsvColumns, records, header: true }),
      rows: records.length,
      cursor: null,
      done: true,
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
    text: recordLines({ format, columns: breakdownCsvColumns, records, header: true }),
    rows: records.length,
    cursor: null,
    done: true,
    truncated: false
  };
};

// Reads log pages from the saved cursor until the part is full or the logs run out.
let readLogs = async (d: {
  record: ClaimedExport;
  owner: string;
  partBytes: number;
  maxRows: number;
}): Promise<PartContent> => {
  let { record } = d;
  let format = record.format as ExportFormat;
  let pageSize = record.includeContent ? maxExportContentPageSize : maxExportPageSize;

  let chunks: string[] = [];
  let size = 0;
  let rows = 0;
  let cursor = record.cursor;

  if (format == 'csv' && !record.parts.length) chunks.push(csvLine(logCsvColumns));

  while (size < d.partBytes) {
    let page = await inferenceLogExportService.exportPage({
      organizationId: record.instance.organization.id,
      instanceId: record.instance.id,
      instanceOid: record.instance.oid,
      filter: usageFilterOf(record),
      includeContent: record.includeContent,
      cursor: cursor ?? undefined,
      limit: Math.min(pageSize, d.maxRows - Number(record.rows) - rows)
    });

    let text = logLines({
      format,
      logs: page.items,
      tokenNames: page.tokenNames,
      consumers: page.consumers,
      header: false
    });
    chunks.push(text);
    size += Buffer.byteLength(text);
    rows += page.items.length;

    if (!page.nextCursor)
      return { text: chunks.join(''), rows, cursor, done: true, truncated: false };
    cursor = page.nextCursor;

    let totalRows = Number(record.rows) + rows;
    if (totalRows >= d.maxRows || Number(record.bytes) + size >= exportMaxBytes) {
      chunks.push(truncationLine({ format, rows: totalRows }));
      return { text: chunks.join(''), rows, cursor, done: true, truncated: true };
    }

    await db.gatewayExport.updateMany({
      where: guarded(record.id, d.owner),
      data: { leaseExpiresAt: leaseUntil() }
    });
  }

  return { text: chunks.join(''), rows, cursor, done: false, truncated: false };
};

export type ExportPartOptions = {
  exportId: string;
  store: ExportStore;
  partBytes?: number;
  maxRows?: number;
  // Test hook: throwing here simulates a worker dying between a step and its checkpoint.
  onStep?: (
    step: 'uploadStarted' | 'partUploaded',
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

  let content: PartContent;
  try {
    content =
      record.kind == 'usage'
        ? await readUsage(record)
        : await readLogs({
            record,
            owner,
            partBytes: options.partBytes ?? exportPartBytes,
            maxRows: options.maxRows ?? exportMaxRows
          });
  } catch (error) {
    if (!isServiceError(error)) throw error;
    await fail(record, owner, errorMessageOf(error), store);
    return { outcome: 'failed' };
  }

  let data = Buffer.from(content.text);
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

  if (data.length) {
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
    let uploaded = await store.uploadPart(record.objectKey, uploadId, number, data);
    await options.onStep?.('partUploaded', { part: number });

    let receipt = { number, etag: uploaded.etag, size: uploaded.size, rows: content.rows };
    let committed = await db.gatewayExport.updateMany({
      where: guarded(record.id, owner),
      data: {
        parts: [...parts, receipt],
        cursor: content.cursor,
        rows: { increment: content.rows },
        bytes: { increment: uploaded.size },
        truncated: content.truncated,
        attempts: 0,
        leaseExpiresAt: leaseUntil()
      }
    });
    if (!committed.count) return { outcome: 'lost' };

    parts.push(receipt);
  }

  if (!content.done) {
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

// Each run writes at most one part of the export's multipart upload. Every write to the export row
// is guarded by the lease, so a worker that lost it changes nothing.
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
  // Exports are user-triggered and each job is a single bounded part.
  workerOpts: { concurrency: 5 }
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
