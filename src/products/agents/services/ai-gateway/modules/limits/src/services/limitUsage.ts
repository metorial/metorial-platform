import { Service } from '@lowerdeck/service';
import {
  db,
  type Consumer,
  type GatewayToken,
  type Instance,
  type Limit,
  type Project,
  type Ruleset
} from '@mtsrc/ai-gateway-db';
import { toGatewayLimit } from '@mtsrc/ai-gateway-spec';
import { getLimitStore } from '../internal/store';
import { consumerScopeId } from '../lib/rules';
import { readLimitUsage, type LimitUsageRead, type LimitUsageSubject } from '../lib/usage';

export let limitOwnerInclude = {
  ruleset: {
    include: {
      ownerToken: { select: { id: true } },
      ownerConsumer: { select: { ref: true } }
    }
  }
} as const;

export type LimitWithOwner = Limit & {
  ruleset: Ruleset & {
    ownerToken: Pick<GatewayToken, 'id'> | null;
    ownerConsumer: Pick<Consumer, 'ref'> | null;
  };
};

export type LimitWithOwnerAndInstance = LimitWithOwner & { instance: Pick<Instance, 'id'> };

// A limit row has one counter only when its owner pins it down: the instance pool of the global
// rules, or a custom ruleset's token or consumer. Per-member limits of shared rulesets count per
// person and shared pools per assignment, so they are read per subject instead.
export let limitCounterOf = (
  instance: Pick<Instance, 'id'>,
  limit: LimitWithOwner
): Pick<LimitUsageSubject, 'scope' | 'scopeId'> | null => {
  if (limit.ruleset.ownerToken)
    return { scope: 'token', scopeId: limit.ruleset.ownerToken.id };

  if (limit.ruleset.ownerConsumer) {
    return {
      scope: 'consumer',
      scopeId: consumerScopeId({
        instanceId: instance.id,
        consumerRef: limit.ruleset.ownerConsumer.ref
      })
    };
  }

  if (limit.ruleset.kind == 'global' && limit.pool == 'shared') {
    return { scope: 'instance', scopeId: instance.id };
  }

  return null;
};

let subjectsOf = (instance: Pick<Instance, 'id'>, limits: LimitWithOwner[]) =>
  limits.flatMap(limit => {
    let counter = limitCounterOf(instance, limit);
    return counter ? [{ ...toGatewayLimit(limit), ...counter }] : [];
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
      limits: subjectsOf(d.instance, d.limits)
    });
  }

  // Counters only; for callers that span instances and have no use for plan limits.
  async readLimits(d: { limits: LimitWithOwnerAndInstance[]; now?: Date }) {
    let usage = await readLimitUsage({
      store: getLimitStore(),
      now: (d.now ?? new Date()).getTime(),
      project: { id: '', platformLimits: [] },
      limits: d.limits.flatMap(limit => subjectsOf(limit.instance, [limit]))
    });

    return usage.limits;
  }

  async readForIds(d: { instance: Instance & { project: Project }; limitIds?: string[] }) {
    let limits = d.limitIds?.length
      ? await db.limit.findMany({
          where: { instanceOid: d.instance.oid, id: { in: d.limitIds } },
          include: limitOwnerInclude
        })
      : [];

    return await this.read({ instance: d.instance, limits });
  }
}

export let limitUsageService = Service.create(
  'limitUsageService',
  () => new LimitUsageServiceImpl()
).build();
