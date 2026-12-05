import { notFoundError, preconditionFailedError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { ID, type Instance } from '@mtsrc/ai-gateway-db';
import type {
  LogFilter,
  UsageFilter,
  UsageGroupBy,
  UsageOrderBy,
  UsageTimelineGroupBy
} from '@mtsrc/ai-gateway-spec';
import {
  deleteInferenceContentObjects,
  getStore,
  isStoreConfigured,
  loadInferenceContents,
  storeInferenceContents,
  type InferenceContentDocument,
  type InferenceLogDocument,
  type PendingInferenceContent
} from '@mtsrc/ai-gateway-store';
import { createBufferedWriter } from '../lib/bufferedWriter';
import { markModelUsageDirty } from '../lib/modelUsageDirty';
import { splitLogCost } from '../lib/cost';
import {
  decodeLogCursor,
  encodeLogCursor,
  newerThanCursor,
  olderThanCursor
} from '../lib/cursor';
import { usageFilterMatch } from '../lib/filter';
import { resolveUsageLabels } from '../lib/labels';
import {
  buildUsageBreakdown,
  buildUsageTimeline,
  clampUsageFilter,
  noneSeriesKey,
  otherSeriesKey,
  previousUsageFilter,
  resolveUsageRange,
  timelineSeriesLimit,
  usageGroupStages,
  usageTimelineLatencyStages,
  usageTimelineStages,
  usageTtftStages,
  type UsageGroupDocument,
  type UsageInterval,
  type UsageTimelineDocument,
  type UsageTimelineLatencyDocument,
  type UsageTtftDocument
} from '../lib/usage';

let dayMs = 24 * 60 * 60 * 1000;
let maxListLimit = 100;
let defaultBreakdownLimit = 10;

type PendingLog = { log: InferenceLogDocument; content?: PendingInferenceContent };

type LogInstance = Pick<Instance, 'oid' | 'id' | 'logRetentionDays'>;

let writer = createBufferedWriter<PendingLog>({
  flushIntervalMs: 1000,
  maxBatch: 500,
  maxBuffered: 20_000,
  write: async entries => {
    let store = getStore();
    await store.ready();

    let contents = await storeInferenceContents(
      entries.flatMap(entry => (entry.content ? [entry.content] : []))
    );
    let stored = new Set(contents.map(content => content._id));

    let logs = entries.map(entry =>
      entry.log.hasContent && !stored.has(entry.log._id)
        ? { ...entry.log, hasContent: false }
        : entry.log
    );

    await Promise.all([
      store.inferenceLogs.insertMany(logs, { ordered: false }),
      contents.length
        ? store.inferenceContents.insertMany(contents, { ordered: false })
        : undefined
    ]);
  },
  onDrop: (dropped, reason, error) =>
    console.error(`[ai-gateway] Dropped ${dropped} inference log(s): ${reason}`, error ?? '')
});

let assertStore = () => {
  if (!isStoreConfigured()) {
    throw new ServiceError(
      preconditionFailedError({ message: 'The inference log store is not configured.' })
    );
  }

  return getStore();
};

class InferenceLogServiceImpl {
  newLogId() {
    return ID.generateIdSync('inferenceLog');
  }

  record(d: {
    log: Omit<InferenceLogDocument, 'expiresAt' | 'hasContent' | 'cost'>;
    retentionDays: number;
    content?: { request: unknown; response?: unknown; retentionDays: number };
  }) {
    if (!isStoreConfigured()) return;

    markModelUsageDirty(d.log.instanceId);

    let now = d.log.timing.completedAt;
    let expiresAt = new Date(now.getTime() + d.retentionDays * dayMs);

    writer.push({
      log: {
        ...d.log,
        cost: splitLogCost(d.log),
        hasContent: !!d.content,
        expiresAt
      },
      content: d.content && {
        _id: d.log._id,
        organizationId: d.log.organizationId,
        instanceId: d.log.instanceId,
        request: d.content.request,
        response: d.content.response,
        createdAt: now,
        expiresAt: new Date(
          Math.min(now.getTime() + d.content.retentionDays * dayMs, expiresAt.getTime())
        )
      }
    });
  }

  async flush() {
    await writer.flush();
  }

  async close() {
    await writer.close();
  }

  // Newest first. A request id matches the client's `x-request-id` or the log id and ignores every
  // other filter, so support can paste either.
  async listLogs(d: {
    instance: LogInstance;
    filter?: LogFilter;
    requestId?: string;
    after?: string;
    before?: string;
    limit?: number;
  }) {
    let store = assertStore();
    await store.ready();

    let limit = Math.min(Math.max(d.limit ?? 50, 1), maxListLimit);

    let match = d.requestId
      ? {
          instanceId: d.instance.id,
          $or: [{ requestId: d.requestId }, { _id: d.requestId }]
        }
      : {
          ...usageFilterMatch({
            instanceId: d.instance.id,
            filter: this.resolveLogFilter({ instance: d.instance, filter: d.filter })
          }),
          ...(d.filter?.ids?.length ? { _id: { $in: d.filter.ids } } : {})
        };

    let backward = !!d.before && !d.after;
    let cursor = d.after
      ? decodeLogCursor(d.after)
      : d.before
        ? decodeLogCursor(d.before)
        : null;
    let order: 1 | -1 = backward ? 1 : -1;

    let found = await store.inferenceLogs
      .find(
        cursor
          ? { $and: [match, backward ? newerThanCursor(cursor) : olderThanCursor(cursor)] }
          : match
      )
      .sort({ 'timing.receivedAt': order, _id: order })
      .limit(limit + 1)
      .lean<InferenceLogDocument[]>();

    let hasMore = found.length > limit;
    let items = found.slice(0, limit);
    if (backward) items.reverse();

    let pagination = {
      hasMoreBefore: backward ? hasMore : !!cursor,
      hasMoreAfter: backward ? true : hasMore
    };

    return {
      items,
      pagination,
      cursors: {
        before: pagination.hasMoreBefore && items[0] ? encodeLogCursor(items[0]) : null,
        after:
          pagination.hasMoreAfter && items.length
            ? encodeLogCursor(items[items.length - 1]!)
            : null
      }
    };
  }

  async getLog(d: { organizationId: string; logId: string; includeContent?: boolean }) {
    let store = assertStore();
    await store.ready();

    let log = await store.inferenceLogs
      .findOne({ _id: d.logId, organizationId: d.organizationId })
      .lean<InferenceLogDocument>();
    if (!log) throw new ServiceError(notFoundError('inference_log'));

    let document =
      d.includeContent && log.hasContent
        ? await store.inferenceContents
            .findOne({ _id: d.logId, organizationId: d.organizationId })
            .lean<InferenceContentDocument>()
        : null;

    let content = document
      ? ((await loadInferenceContents([document])).get(document._id) ?? null)
      : null;

    return { log, content };
  }

  async deleteLog(d: { instance: LogInstance; organizationId: string; logId: string }) {
    let store = assertStore();
    await store.ready();

    let log = await store.inferenceLogs
      .findOneAndDelete({
        _id: d.logId,
        organizationId: d.organizationId,
        instanceId: d.instance.id
      })
      .lean<InferenceLogDocument>();
    if (!log) throw new ServiceError(notFoundError('inference_log'));

    let content = await store.inferenceContents
      .findOneAndDelete({ _id: d.logId, organizationId: d.organizationId })
      .lean<InferenceContentDocument>();
    if (content) await deleteInferenceContentObjects([content]);

    return log;
  }

  async usageBreakdown(d: {
    instance: LogInstance;
    filter: UsageFilter;
    groupBy?: UsageGroupBy;
    orderBy?: UsageOrderBy;
    limit?: number;
    compareToPrevious?: boolean;
  }) {
    let filter = clampUsageFilter(d.filter, { retentionDays: d.instance.logRetentionDays });

    let [current, previous] = await Promise.all([
      this.aggregateBreakdown({
        instance: d.instance,
        filter,
        groupBy: d.groupBy,
        orderBy: d.orderBy ?? 'cost',
        limit: d.groupBy ? (d.limit ?? defaultBreakdownLimit) : 0
      }),
      d.compareToPrevious
        ? this.aggregateBreakdown({
            instance: d.instance,
            filter: previousUsageFilter(filter),
            orderBy: 'cost',
            limit: 0
          })
        : null
    ]);

    let labels = d.groupBy
      ? await resolveUsageLabels({
          instanceOid: d.instance.oid,
          groupBy: d.groupBy,
          keys: current.rows.map(row => row.key)
        })
      : new Map<string | null, string | null>();

    return {
      from: filter.from,
      to: filter.to,
      groupBy: d.groupBy ?? null,
      rows: current.rows.map(row => ({ ...row, label: labels.get(row.key) ?? null })),
      other: current.other,
      total: current.total,
      previousTotal: previous?.total ?? null
    };
  }

  async usageTimeline(d: {
    instance: LogInstance;
    filter: UsageFilter;
    interval?: UsageInterval;
    groupBy?: UsageTimelineGroupBy;
  }) {
    let filter = clampUsageFilter(d.filter, { retentionDays: d.instance.logRetentionDays });
    let range = resolveUsageRange({ from: filter.from, to: filter.to, interval: d.interval });

    let store = assertStore();
    await store.ready();

    let top = d.groupBy
      ? await this.usageBreakdown({
          instance: d.instance,
          filter,
          groupBy: d.groupBy,
          limit: timelineSeriesLimit
        })
      : null;

    let match = {
      $match: usageFilterMatch({
        instanceId: d.instance.id,
        filter: { ...filter, from: range.from }
      })
    };

    let [rows, latency] = await Promise.all([
      store.inferenceLogs.aggregate<UsageTimelineDocument>([
        match,
        ...usageTimelineStages({ intervalMs: range.intervalMs, groupBy: d.groupBy })
      ]),
      store.inferenceLogs.aggregate<UsageTimelineLatencyDocument>([
        match,
        ...usageTimelineLatencyStages({ intervalMs: range.intervalMs })
      ])
    ]);

    let timeline = buildUsageTimeline({
      range,
      rows,
      latency,
      seriesKeys: top?.rows.map(row => row.key)
    });

    return {
      ...timeline,
      groupBy: d.groupBy ?? null,
      keys: top
        ? [
            ...top.rows.map(row => ({ key: row.key ?? noneSeriesKey, label: row.label })),
            ...(top.other ? [{ key: otherSeriesKey, label: null }] : [])
          ]
        : []
    };
  }

  private resolveLogFilter(d: { instance: LogInstance; filter?: LogFilter }): UsageFilter {
    let to = d.filter?.to ?? new Date();
    let from = d.filter?.from ?? new Date(to.getTime() - d.instance.logRetentionDays * dayMs);

    return clampUsageFilter(
      { ...d.filter, from, to },
      { retentionDays: d.instance.logRetentionDays }
    );
  }

  private async aggregateBreakdown(d: {
    instance: LogInstance;
    filter: UsageFilter;
    groupBy?: UsageGroupBy;
    orderBy: UsageOrderBy;
    limit: number;
  }) {
    let store = assertStore();
    await store.ready();

    let match = { $match: usageFilterMatch({ instanceId: d.instance.id, filter: d.filter }) };

    let [groups, ttft] = await Promise.all([
      store.inferenceLogs.aggregate<UsageGroupDocument>([
        match,
        ...usageGroupStages(d.groupBy)
      ]),
      store.inferenceLogs.aggregate<UsageTtftDocument>([match, ...usageTtftStages(d.groupBy)])
    ]);

    return buildUsageBreakdown({ groups, ttft, orderBy: d.orderBy, limit: d.limit });
  }
}

export let inferenceLogService = Service.create(
  'inferenceLogService',
  () => new InferenceLogServiceImpl()
).build();
