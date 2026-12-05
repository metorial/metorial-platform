import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { db, getId, withTransaction, type Instance, type Ruleset } from '@mtsrc/ai-gateway-db';
import { assertResponseCacheAvailable } from '@mtsrc/ai-gateway-module-cache';
import { guardrailService } from '@mtsrc/ai-gateway-module-guardrails';
import {
  maxSharedRulesetsPerInstance,
  rulesetPriorityGap,
  type GuardrailPolicy,
  type RulesetConfig
} from '@mtsrc/ai-gateway-spec';
import {
  consumerCacheTag,
  getCachedGatewayToken,
  instanceCacheTag,
  rulesetCacheTag
} from '../lib/tokenCache';
import { consumerService } from './consumer';

export let rulesetDetailInclude = {
  ownerToken: { select: { id: true, name: true } },
  ownerConsumer: { select: { ref: true, name: true } },
  modelAccessPolicy: { include: { _count: { select: { rules: true } } } },
  _count: { select: { limits: true, assignments: true } }
} as const;

// Who a ruleset belongs to, as callers name it: the instance's global rules, a token's or a
// consumer's custom rules, or a shared ruleset by id.
export type RulesetOwnerInput =
  | { scope: 'instance' }
  | { scope: 'token'; tokenId: string }
  | { scope: 'consumer'; consumerRef: string }
  | { scope: 'ruleset'; rulesetId: string };

export let globalRulesetAlias = 'global';

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

let configSections = ['guardrails', 'responseCache', 'promptCaching', 'data'] as const;

let hasEnforced = (config: RulesetConfig) => {
  let checks = Object.values(config.guardrails ?? {});
  let data = Object.values(config.data ?? {});

  return [...checks, ...data, config.responseCache, config.promptCaching].some(
    value => !!value?.enforced
  );
};

let guardrailPolicyOf = (config: RulesetConfig): GuardrailPolicy | null => {
  let guardrails = config.guardrails;
  if (!guardrails) return null;

  return {
    ...(guardrails.pii ? { pii: guardrails.pii } : {}),
    ...(guardrails.secrets ? { secrets: guardrails.secrets } : {}),
    ...(guardrails.blockedTerms ? { blockedTerms: guardrails.blockedTerms } : {})
  };
};

class RulesetServiceImpl {
  async ensureGlobalRuleset(d: { instance: Pick<Instance, 'oid'> }) {
    return await db.ruleset.upsert({
      where: { globalInstanceOid: d.instance.oid },
      create: {
        ...getId('ruleset'),
        kind: 'global',
        instanceOid: d.instance.oid,
        globalInstanceOid: d.instance.oid
      },
      update: {},
      include: rulesetDetailInclude
    });
  }

  // Custom rulesets are created on their first write; reads of an owner without one return null.
  async resolveOwner(d: {
    instance: Instance;
    owner: RulesetOwnerInput;
    ensure: true;
  }): Promise<Ruleset>;
  async resolveOwner(d: {
    instance: Instance;
    owner: RulesetOwnerInput;
    ensure?: false;
  }): Promise<Ruleset | null>;
  async resolveOwner(d: { instance: Instance; owner: RulesetOwnerInput; ensure?: boolean }) {
    if (d.owner.scope == 'instance') return await this.ensureGlobalRuleset(d);

    if (d.owner.scope == 'ruleset') {
      return await this.getRulesetById({ instance: d.instance, rulesetId: d.owner.rulesetId });
    }

    if (d.owner.scope == 'token') {
      let token = await db.gatewayToken.findFirst({
        where: { id: d.owner.tokenId, instanceOid: d.instance.oid, kind: 'standard' }
      });
      if (!token) throw new ServiceError(notFoundError('gateway_token', d.owner.tokenId));

      if (!d.ensure)
        return await db.ruleset.findUnique({ where: { ownerTokenOid: token.oid } });

      return await db.ruleset.upsert({
        where: { ownerTokenOid: token.oid },
        create: {
          ...getId('ruleset'),
          kind: 'custom',
          instanceOid: d.instance.oid,
          ownerTokenOid: token.oid
        },
        update: {}
      });
    }

    let consumer = await consumerService.getConsumerByRef({
      instance: d.instance,
      consumerRef: d.owner.consumerRef
    });

    if (!d.ensure) {
      return await db.ruleset.findUnique({ where: { ownerConsumerOid: consumer.oid } });
    }

    return await db.ruleset.upsert({
      where: { ownerConsumerOid: consumer.oid },
      create: {
        ...getId('ruleset'),
        kind: 'custom',
        instanceOid: d.instance.oid,
        ownerConsumerOid: consumer.oid
      },
      update: {}
    });
  }

  async getRulesetById(d: { instance: Pick<Instance, 'oid'>; rulesetId: string }) {
    if (d.rulesetId == globalRulesetAlias) return await this.ensureGlobalRuleset(d);

    let ruleset = await db.ruleset.findFirst({
      where: { id: d.rulesetId, instanceOid: d.instance.oid, archivedAt: null },
      include: rulesetDetailInclude
    });
    if (!ruleset) throw new ServiceError(notFoundError('ruleset', d.rulesetId));

    return ruleset;
  }

  async listRulesets(d: { instance: Pick<Instance, 'oid'>; ids?: string[]; search?: string }) {
    let search = d.search?.trim();

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.ruleset.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              kind: 'shared',
              archivedAt: null,
              id: d.ids?.length ? { in: d.ids } : undefined,
              name: search ? { contains: search, mode: 'insensitive' } : undefined
            },
            include: rulesetDetailInclude
          })
      )
    );
  }

  async createRuleset(d: {
    instance: Instance;
    input: { name: string; description?: string | null; config?: RulesetConfig };
    createdByRef?: string;
  }) {
    let config = d.input.config ?? {};
    this.assertValidConfig({ kind: 'shared', config });

    return await withTransaction(async db => {
      let count = await db.ruleset.count({
        where: { instanceOid: d.instance.oid, kind: 'shared', archivedAt: null }
      });
      if (count >= maxSharedRulesetsPerInstance) {
        throw badRequest(
          `An instance can have at most ${maxSharedRulesetsPerInstance} rulesets.`
        );
      }

      let last = await db.ruleset.findFirst({
        where: { instanceOid: d.instance.oid, kind: 'shared' },
        orderBy: { priority: 'desc' },
        select: { priority: true }
      });

      return await db.ruleset.create({
        data: {
          ...getId('ruleset'),
          kind: 'shared',
          name: d.input.name.trim(),
          description: d.input.description ?? null,
          priority: (last?.priority ?? 0) + rulesetPriorityGap,
          config,
          createdByRef: d.createdByRef,
          instanceOid: d.instance.oid
        },
        include: rulesetDetailInclude
      });
    });
  }

  // Each config section in the input replaces that section; `null` clears it to "not set".
  async updateRuleset(d: {
    instance: Instance;
    ruleset: Ruleset;
    input: {
      name?: string;
      description?: string | null;
      config?: { [K in keyof RulesetConfig]?: RulesetConfig[K] | null };
    };
  }) {
    if (
      d.ruleset.kind != 'shared' &&
      (d.input.name !== undefined || d.input.description !== undefined)
    ) {
      throw badRequest('Only shared rulesets have a name and description.');
    }

    let config = { ...d.ruleset.config } as Record<string, unknown>;
    for (let section of configSections) {
      let value = d.input.config?.[section];
      if (value === undefined) continue;

      if (value === null) delete config[section];
      else config[section] = value;
    }

    this.assertValidConfig({ kind: d.ruleset.kind, config: config as RulesetConfig });

    let ruleset = await db.ruleset.update({
      where: { oid: d.ruleset.oid },
      data: {
        name: d.input.name?.trim(),
        description: d.input.description,
        config: config as RulesetConfig,
        revision: { increment: 1 }
      },
      include: rulesetDetailInclude
    });

    await this.clearRulesetCache({ instance: d.instance, ruleset });

    return ruleset;
  }

  async archiveRuleset(d: { instance: Instance; ruleset: Ruleset }) {
    if (d.ruleset.kind != 'shared') throw badRequest('Only shared rulesets can be archived.');

    let ruleset = await db.ruleset.update({
      where: { oid: d.ruleset.oid },
      data: { archivedAt: d.ruleset.archivedAt ?? new Date() },
      include: rulesetDetailInclude
    });

    await this.clearRulesetCache({ instance: d.instance, ruleset });

    return ruleset;
  }

  // Moves a ruleset between two neighbours in the instance's list. Priorities are gapped, so this
  // usually writes one row; when a gap is used up the whole list is renumbered.
  async reorderRuleset(d: {
    instance: Instance;
    ruleset: Ruleset;
    beforeRulesetId?: string;
    afterRulesetId?: string;
  }) {
    if (d.ruleset.kind != 'shared') throw badRequest('Only shared rulesets can be reordered.');

    await withTransaction(async db => {
      let list = await db.ruleset.findMany({
        where: {
          instanceOid: d.instance.oid,
          kind: 'shared',
          archivedAt: null,
          oid: { not: d.ruleset.oid }
        },
        orderBy: { priority: 'asc' },
        select: { oid: true, id: true, priority: true }
      });

      let index = d.beforeRulesetId
        ? list.findIndex(item => item.id == d.beforeRulesetId)
        : d.afterRulesetId
          ? list.findIndex(item => item.id == d.afterRulesetId) + 1
          : list.length;
      if (index < 0 || (d.afterRulesetId && index == 0)) {
        throw new ServiceError(
          notFoundError('ruleset', d.beforeRulesetId ?? d.afterRulesetId ?? '')
        );
      }

      let previous = list[index - 1]?.priority ?? 0;
      let next = list[index]?.priority ?? previous + 2 * rulesetPriorityGap;

      if (next - previous > 1) {
        await db.ruleset.update({
          where: { oid: d.ruleset.oid },
          data: { priority: Math.floor((previous + next) / 2) }
        });
        return;
      }

      let ordered = [...list.slice(0, index), d.ruleset, ...list.slice(index)];
      for (let [position, item] of ordered.entries()) {
        await db.ruleset.update({
          where: { oid: item.oid },
          data: { priority: (position + 1) * rulesetPriorityGap }
        });
      }
    });

    await getCachedGatewayToken.clearByTagAndWait(instanceCacheTag(d.instance.id));

    return await this.getRulesetById({ instance: d.instance, rulesetId: d.ruleset.id });
  }

  async bumpRevision(d: { instance: Instance; rulesetOid: bigint }) {
    let ruleset = await db.ruleset.update({
      where: { oid: d.rulesetOid },
      data: { revision: { increment: 1 } }
    });

    await this.clearRulesetCache({ instance: d.instance, ruleset });

    return ruleset;
  }

  async clearRulesetCache(d: {
    instance: Pick<Instance, 'id'>;
    ruleset: Pick<Ruleset, 'id' | 'kind' | 'ownerTokenOid' | 'ownerConsumerOid'>;
  }) {
    if (d.ruleset.kind == 'global') {
      await getCachedGatewayToken.clearByTagAndWait(instanceCacheTag(d.instance.id));
      return;
    }

    if (d.ruleset.ownerTokenOid) {
      let token = await db.gatewayToken.findUniqueOrThrow({
        where: { oid: d.ruleset.ownerTokenOid }
      });
      await getCachedGatewayToken.clearAndWait({ prefix: token.prefix });
      return;
    }

    if (d.ruleset.ownerConsumerOid) {
      let consumer = await db.consumer.findUniqueOrThrow({
        where: { oid: d.ruleset.ownerConsumerOid }
      });
      await getCachedGatewayToken.clearByTagAndWait(
        consumerCacheTag({ instanceId: d.instance.id, consumerRef: consumer.ref })
      );
      return;
    }

    await getCachedGatewayToken.clearByTagAndWait(rulesetCacheTag(d.ruleset.id));
  }

  assertCanEnforce(d: { kind: Ruleset['kind']; enforced: boolean | undefined }) {
    if (d.enforced && d.kind == 'custom') {
      throw badRequest(
        'Custom rules cannot be enforced. Enforce the rule on the global rules or a shared ruleset instead.'
      );
    }
  }

  private assertValidConfig(d: { kind: Ruleset['kind']; config: RulesetConfig }) {
    this.assertCanEnforce({ kind: d.kind, enforced: hasEnforced(d.config) });
    guardrailService.assertValidPolicy(guardrailPolicyOf(d.config));

    if (d.config.responseCache?.enabled) assertResponseCacheAvailable();
  }
}

export let rulesetService = Service.create(
  'rulesetService',
  () => new RulesetServiceImpl()
).build();
