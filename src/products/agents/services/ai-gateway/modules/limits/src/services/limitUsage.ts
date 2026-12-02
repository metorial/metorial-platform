import { Service } from '@lowerdeck/service';
import {
  db,
  type Consumer,
  type GatewayToken,
  type Instance,
  type Limit,
  type Project
} from '@mtsrc/ai-gateway-db';
import { toGatewayLimit } from '@mtsrc/ai-gateway-spec';
import { getLimitStore } from '../internal/store';
import { consumerScopeId } from '../lib/rules';
import { readLimitUsage, type LimitUsageRead, type LimitUsageSubject } from '../lib/usage';

export type LimitWithOwner = Limit & {
  token: Pick<GatewayToken, 'id'> | null;
  consumer: Pick<Consumer, 'ref'> | null;
};

export type LimitWithOwnerAndInstance = LimitWithOwner & { instance: Pick<Instance, 'id'> };

let subjectOf = (
  instance: Pick<Instance, 'id'>,
  limit: LimitWithOwner
): LimitUsageSubject => ({
  ...toGatewayLimit(limit),
  scope: limit.scope,
  scopeId:
    limit.scope == 'token'
      ? limit.token!.id
      : limit.scope == 'consumer'
        ? consumerScopeId({ instanceId: instance.id, consumerRef: limit.consumer!.ref })
        : instance.id
});

class LimitUsageServiceImpl {
  async read(d: {
    instance: Instance & { project: Project };
    limits: LimitWithOwner[];
    now?: Date;
  }): Promise<LimitUsageRead> {
    return await readLimitUsage({
      store: getLimitStore(),
      now: (d.now ?? new Date()).getTime(),
      project: d.instance.project,
      limits: d.limits.map(limit => subjectOf(d.instance, limit))
    });
  }

  // Counters only; for callers that span instances and have no use for plan limits.
  async readLimits(d: { limits: LimitWithOwnerAndInstance[]; now?: Date }) {
    let usage = await readLimitUsage({
      store: getLimitStore(),
      now: (d.now ?? new Date()).getTime(),
      project: { id: '', platformLimits: [] },
      limits: d.limits.map(limit => subjectOf(limit.instance, limit))
    });

    return usage.limits;
  }

  async readForIds(d: { instance: Instance & { project: Project }; limitIds?: string[] }) {
    let limits = d.limitIds?.length
      ? await db.limit.findMany({
          where: { instanceOid: d.instance.oid, id: { in: d.limitIds } },
          include: { token: true, consumer: true }
        })
      : [];

    return await this.read({ instance: d.instance, limits });
  }
}

export let limitUsageService = Service.create(
  'limitUsageService',
  () => new LimitUsageServiceImpl()
).build();
