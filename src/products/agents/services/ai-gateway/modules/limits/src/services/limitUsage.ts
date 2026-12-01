import { Service } from '@lowerdeck/service';
import { db, type GatewayToken, type Instance, type Project } from '@mtsrc/ai-gateway-db';
import { getLimitStore } from '../internal/store';
import { readLimitUsage } from '../lib/usage';

class LimitUsageServiceImpl {
  async read(d: {
    instance: Instance & { project: Project };
    tokens?: Pick<GatewayToken, 'id' | 'limits'>[];
    consumerRefs?: string[];
    now?: Date;
  }) {
    let consumerRefs = [...new Set(d.consumerRefs ?? [])];
    let rows = consumerRefs.length
      ? await db.consumer.findMany({
          where: { instanceOid: d.instance.oid, ref: { in: consumerRefs } },
          select: { ref: true, limits: true }
        })
      : [];
    let limitsOf = new Map(rows.map(row => [row.ref, row.limits]));

    return await readLimitUsage({
      store: getLimitStore(),
      now: (d.now ?? new Date()).getTime(),
      project: d.instance.project,
      instance: d.instance,
      tokens: d.tokens ?? [],
      consumers: consumerRefs.map(ref => ({ ref, limits: limitsOf.get(ref) ?? [] }))
    });
  }

  async readForIds(d: {
    instance: Instance & { project: Project };
    tokenIds?: string[];
    consumerRefs?: string[];
  }) {
    let tokens = d.tokenIds?.length
      ? await db.gatewayToken.findMany({
          where: { instanceOid: d.instance.oid, id: { in: d.tokenIds } }
        })
      : [];

    return await this.read({ instance: d.instance, tokens, consumerRefs: d.consumerRefs });
  }
}

export let limitUsageService = Service.create(
  'limitUsageService',
  () => new LimitUsageServiceImpl()
).build();
