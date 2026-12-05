import { preconditionFailedError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db } from '@mtsrc/ai-gateway-db';
import type { UsageFilter } from '@mtsrc/ai-gateway-spec';
import {
  getStore,
  isStoreConfigured,
  loadInferenceContents,
  type InferenceContent,
  type InferenceContentDocument,
  type InferenceLogDocument
} from '@mtsrc/ai-gateway-store';
import { decodeLogCursor, encodeLogCursor } from '../lib/cursor';
import { exportCursorMatch } from '../lib/exportCursor';
import { usageFilterMatch } from '../lib/filter';
import { toPublicInferenceLog, type PublicInferenceLog } from '../lib/publicShape';

export let maxExportPageSize = 2000;

export let maxExportContentPageSize = 100;

// Bodies are loaded a few at a time so a page with content stops close to its byte budget.
let contentBatchSize = 5;

class InferenceLogExportServiceImpl {
  // `maxBytes` bounds the page by the JSON size of its rows; a page always holds at least one row.
  async exportPage(d: {
    organizationId: string;
    instanceId: string;
    instanceOid: bigint;
    filter: UsageFilter;
    includeContent?: boolean;
    cursor?: string;
    limit?: number;
    maxBytes?: number;
  }) {
    if (!isStoreConfigured()) {
      throw new ServiceError(
        preconditionFailedError({ message: 'The inference log store is not configured.' })
      );
    }

    let store = getStore();
    await store.ready();

    let maxLimit = d.includeContent ? maxExportContentPageSize : maxExportPageSize;
    let limit = Math.min(Math.max(d.limit ?? maxLimit, 1), maxLimit);

    let match = exportCursorMatch({
      match: {
        ...usageFilterMatch({ instanceId: d.instanceId, filter: d.filter }),
        organizationId: d.organizationId
      },
      from: d.filter.from,
      to: d.filter.to,
      cursor: d.cursor ? decodeLogCursor(d.cursor) : undefined
    });

    let logs = await store.inferenceLogs
      .find(match)
      .sort({ 'timing.receivedAt': 1, _id: 1 })
      .limit(limit + 1)
      .lean<InferenceLogDocument[]>();

    let candidates = logs.slice(0, limit);
    let { items, included } = await this.collect({ ...d, logs: candidates });

    let hasMore = logs.length > limit || included.length < candidates.length;
    let last = included[included.length - 1];

    let consumerRefs = [
      ...new Set(included.flatMap(log => (log.consumerRef ? [log.consumerRef] : [])))
    ];

    let [tokens, consumers] = await Promise.all([
      db.gatewayToken.findMany({
        where: {
          instanceOid: d.instanceOid,
          id: { in: [...new Set(included.map(log => log.tokenId))] }
        },
        select: { id: true, name: true }
      }),
      consumerRefs.length
        ? db.consumer.findMany({
            where: { instanceOid: d.instanceOid, ref: { in: consumerRefs } },
            select: { ref: true, name: true, email: true }
          })
        : []
    ]);

    return {
      items,
      tokenNames: Object.fromEntries(tokens.map(token => [token.id, token.name])),
      consumers: Object.fromEntries(
        consumers.map(consumer => [
          consumer.ref,
          { name: consumer.name, email: consumer.email }
        ])
      ),
      nextCursor: hasMore && last ? encodeLogCursor(last) : null
    };
  }

  private async collect(d: {
    organizationId: string;
    includeContent?: boolean;
    maxBytes?: number;
    logs: InferenceLogDocument[];
  }) {
    let budget = d.maxBytes ?? Infinity;
    let batchSize = d.includeContent ? contentBatchSize : d.logs.length;

    let items: PublicInferenceLog[] = [];
    let included: InferenceLogDocument[] = [];
    let size = 0;

    for (
      let start = 0;
      start < d.logs.length && (size < budget || !included.length);
      start += batchSize
    ) {
      let batch = d.logs.slice(start, start + batchSize);
      let contents = await this.loadContents({ ...d, logs: batch });

      for (let log of batch) {
        if (included.length && size >= budget) break;

        let item = toPublicInferenceLog(log, {
          content: d.includeContent ? contents.get(log._id) : null
        });
        if (Number.isFinite(budget)) size += JSON.stringify(item).length;

        items.push(item);
        included.push(log);
      }
    }

    return { items, included };
  }

  private async loadContents(d: {
    organizationId: string;
    includeContent?: boolean;
    logs: InferenceLogDocument[];
  }) {
    let ids = d.logs.filter(log => log.hasContent).map(log => log._id);
    if (!d.includeContent || !ids.length) return new Map<string, InferenceContent>();

    let documents = await getStore()
      .inferenceContents.find({ _id: { $in: ids }, organizationId: d.organizationId })
      .lean<InferenceContentDocument[]>();

    return await loadInferenceContents(documents);
  }
}

export let inferenceLogExportService = Service.create(
  'inferenceLogExportService',
  () => new InferenceLogExportServiceImpl()
).build();
