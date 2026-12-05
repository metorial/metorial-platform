import { badRequestError, conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  withTransaction,
  type Instance,
  type Limit,
  type Prisma,
  type Ruleset
} from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';
import {
  limitIntervalToDb,
  maxLimitsPerOwner,
  type GatewayLimitInput,
  type GatewayLimitMetric,
  type GatewayLimitMode,
  type GatewayLimitPool
} from '@mtsrc/ai-gateway-spec';
import { rulesetService, type RulesetOwnerInput } from './ruleset';

export let limitInclude = {
  ruleset: {
    include: {
      ownerToken: { select: { id: true, name: true } },
      ownerConsumer: { select: { ref: true, name: true } }
    }
  },
  _count: { select: { alerts: true } }
} as const;

export type LimitOwnerInput = RulesetOwnerInput;

let isUniqueViolation = (error: unknown) =>
  (error as { code?: string } | null)?.code == 'P2002';

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

let uniqueLimitConflict = () =>
  new ServiceError(
    conflictError({
      message:
        'A limit with the same metric, interval, mode and pool already exists in these rules.'
    })
  );

class LimitServiceImpl {
  async createLimit(d: {
    instance: Instance;
    owner: LimitOwnerInput;
    input: GatewayLimitInput;
    createdByRef?: string;
  }) {
    let ruleset = await rulesetService.resolveOwner({
      instance: d.instance,
      owner: d.owner,
      ensure: true
    });

    let [limit] = await this.createLimitRows({
      instance: d.instance,
      ruleset,
      inputs: [d.input],
      createdByRef: d.createdByRef
    });

    await rulesetService.bumpRevision({ instance: d.instance, rulesetOid: ruleset.oid });

    return await this.getLimitById({ instance: d.instance, limitId: limit!.id });
  }

  async createLimitRows(d: {
    instance: Pick<Instance, 'oid'>;
    ruleset: Ruleset;
    inputs: GatewayLimitInput[];
    createdByRef?: string;
  }) {
    for (let input of d.inputs) {
      rulesetService.assertCanEnforce({ kind: d.ruleset.kind, enforced: input.enforced });

      if (input.pool == 'shared' && d.ruleset.kind == 'custom' && d.ruleset.ownerTokenOid) {
        throw badRequest(
          'Token limits always count for the token alone; they have no shared pool.'
        );
      }
    }

    try {
      return await withTransaction(async db => {
        let existing = await db.limit.count({ where: { rulesetOid: d.ruleset.oid } });
        if (existing + d.inputs.length > maxLimitsPerOwner) {
          throw badRequest(`A ruleset can have at most ${maxLimitsPerOwner} limits.`);
        }

        let created: Limit[] = [];

        for (let input of d.inputs) {
          created.push(
            await db.limit.create({
              data: {
                ...getId('limit'),
                instanceOid: d.instance.oid,
                rulesetOid: d.ruleset.oid,

                name: input.name ?? null,
                metric: input.metric,
                interval: limitIntervalToDb[input.interval],
                mode: input.mode ?? 'enforce',
                pool: input.pool ?? 'member',
                enforced: !!input.enforced,
                amount: input.amount,

                createdByRef: d.createdByRef
              }
            })
          );
        }

        return created;
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw uniqueLimitConflict();
    }
  }

  async getLimitById(d: { instance: Pick<Instance, 'oid'>; limitId: string }) {
    let limit = await db.limit.findFirst({
      where: { id: d.limitId, instanceOid: d.instance.oid },
      include: limitInclude
    });
    if (!limit) throw new ServiceError(notFoundError('limit', d.limitId));

    return limit;
  }

  // Without an owner filter only the global rules' limits are listed, so the instance page is not
  // buried in every custom and shared ruleset's rows; asking for specific ids opts out.
  async listLimits(d: {
    instance: Instance;
    owner?: LimitOwnerInput;
    metrics?: GatewayLimitMetric[];
    modes?: GatewayLimitMode[];
    pools?: GatewayLimitPool[];
    ids?: string[];
  }) {
    let owner = d.owner ?? (d.ids?.length ? undefined : ({ scope: 'instance' } as const));
    let ruleset = owner
      ? await rulesetService.resolveOwner({ instance: d.instance, owner })
      : undefined;

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.limit.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              rulesetOid: ruleset === undefined ? undefined : (ruleset?.oid ?? -1n),
              metric: d.metrics?.length ? { in: d.metrics } : undefined,
              mode: d.modes?.length ? { in: d.modes } : undefined,
              pool: d.pools?.length ? { in: d.pools } : undefined,
              id: d.ids?.length ? { in: d.ids } : undefined
            },
            include: limitInclude
          })
      )
    );
  }

  async updateLimit(d: {
    instance: Instance;
    limit: Limit;
    input: {
      name?: string | null;
      amount?: number;
      interval?: GatewayLimitInput['interval'];
      mode?: GatewayLimitMode;
      enforced?: boolean;
    };
  }) {
    let ruleset = await db.ruleset.findUniqueOrThrow({ where: { oid: d.limit.rulesetOid } });
    rulesetService.assertCanEnforce({ kind: ruleset.kind, enforced: d.input.enforced });

    let data: Prisma.LimitUpdateInput = {
      name: d.input.name,
      amount: d.input.amount,
      interval: d.input.interval && limitIntervalToDb[d.input.interval],
      mode: d.input.mode,
      enforced: d.input.enforced
    };

    let changesEvaluation =
      (d.input.amount !== undefined && d.input.amount != d.limit.amount) ||
      (d.input.interval !== undefined &&
        limitIntervalToDb[d.input.interval] != d.limit.interval) ||
      (d.input.mode !== undefined && d.input.mode != d.limit.mode);

    try {
      await withTransaction(async db => {
        await db.limit.update({ where: { oid: d.limit.oid }, data });

        if (changesEvaluation) {
          await Events.fire('limits.limit.updated:after', { limitOid: d.limit.oid });
        }
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw uniqueLimitConflict();
    }

    await rulesetService.bumpRevision({ instance: d.instance, rulesetOid: ruleset.oid });

    return await this.getLimitById({ instance: d.instance, limitId: d.limit.id });
  }

  async deleteLimit(d: { instance: Instance; limit: Limit }) {
    let limit = await this.getLimitById({ instance: d.instance, limitId: d.limit.id });

    await db.limit.delete({ where: { oid: d.limit.oid } });
    await rulesetService.bumpRevision({
      instance: d.instance,
      rulesetOid: d.limit.rulesetOid
    });

    return limit;
  }
}

export let limitService = Service.create('limitService', () => new LimitServiceImpl()).build();
