import { preconditionFailedError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db } from '@mtsrc/ai-gateway-db';
import type { UsageFilter } from '@mtsrc/ai-gateway-spec';
import {
  getStore,
  isStoreConfigured,
  type InferenceContentDocument,
  type InferenceLogDocument
} from '@mtsrc/ai-gateway-store';
import { decodeLogCursor, encodeLogCursor } from '../lib/cursor';
import { exportCursorMatch } from '../lib/exportCursor';
import { usageFilterMatch } from '../lib/filter';
import { toPublicInferenceLog } from '../lib/publicShape';

export let maxExportPageSize = 2000;

// Stored bodies can be large, so pages that carry them stay small enough for one RPC response.
export let maxExportContentPageSize = 100;

class InferenceLogExportServiceImpl {
  async exportPage(d: {
    organizationId: string;
    instanceId: string;
    instanceOid: bigint;
    filter: UsageFilter;
    includeContent?: boolean;
    cursor?: string;
    limit?: number;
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

    let hasMore = logs.length > limit;
    let page = logs.slice(0, limit);
    let last = page[page.length - 1];

    let consumerRefs = [
      ...new Set(page.flatMap(log => (log.consumerRef ? [log.consumerRef] : [])))
    ];

    let [contents, tokens, consumers] = await Promise.all([
      this.loadContents({ ...d, logs: page }),
      db.gatewayToken.findMany({
        where: {
          instanceOid: d.instanceOid,
          id: { in: [...new Set(page.map(log => log.tokenId))] }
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
      items: page.map(log =>
        toPublicInferenceLog(log, { content: d.includeContent ? contents.get(log._id) : null })
      ),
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

  private async loadContents(d: {
    organizationId: string;
    includeContent?: boolean;
    logs: InferenceLogDocument[];
  }) {
    let ids = d.logs.filter(log => log.hasContent).map(log => log._id);
    if (!d.includeContent || !ids.length) return new Map<string, InferenceContentDocument>();

    let contents = await getStore()
      .inferenceContents.find({ _id: { $in: ids }, organizationId: d.organizationId })
      .lean<InferenceContentDocument[]>();

    return new Map(contents.map(content => [content._id, content]));
  }
}

export let inferenceLogExportService = Service.create(
  'inferenceLogExportService',
  () => new InferenceLogExportServiceImpl()
).build();
