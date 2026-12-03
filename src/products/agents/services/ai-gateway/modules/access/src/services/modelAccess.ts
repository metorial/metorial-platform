import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  withTransaction,
  type Instance,
  type ModelAccessPolicy,
  type ModelAccessRule,
  type Ruleset
} from '@mtsrc/ai-gateway-db';
import {
  maxModelAccessRulesPerBatch,
  maxModelAccessRulesPerOwner,
  type ModelAccessDefault,
  type ModelAccessEffect,
  type ModelAccessRuleInput,
  type ModelAccessTarget,
  type ModelAccessTargetKind
} from '@mtsrc/ai-gateway-spec';
import { effectiveRulesFor, principalInclude, rulesetReaches } from '../lib/buildPrincipal';
import { loadModelAccessChain } from '../lib/modelAccessCache';
import { evaluateModelAccess, evaluateProviderAccess } from '../lib/modelAccessEvaluation';
import { rulesetService, type RulesetOwnerInput } from './ruleset';

let defaultTargetSearchLimit = 20;
let maxTargetSearchLimit = 100;

export type ModelAccessOwnerInput = RulesetOwnerInput;

let rulesetOwnerInclude = {
  include: {
    ownerToken: { select: { id: true, name: true } },
    ownerConsumer: { select: { ref: true, name: true } }
  }
} as const;

export let modelAccessRuleInclude = {
  policy: { include: { ruleset: rulesetOwnerInclude } }
} as const;

export let modelAccessPolicyInclude = {
  ruleset: rulesetOwnerInclude,
  _count: { select: { rules: true } }
} as const;

export type ModelAccessTargetResult = {
  kind: ModelAccessTargetKind;
  slug: string;
  name: string;
  labSlug: string | null;
  logo: string | null;
  modelCount: number | null;
};

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

let familyDisplayName = (slug: string, modelNames: string[]) => {
  if (!modelNames.length) return slug;

  let split = modelNames.map(name => name.split(/\s+/));
  let prefix: string[] = [];

  for (let i = 0; i < split[0]!.length; i++) {
    let word = split[0]![i];
    if (!split.every(words => words[i] == word)) break;
    prefix.push(word!);
  }

  return prefix.length ? prefix.join(' ') : slug;
};

class ModelAccessServiceImpl {
  async getPolicy(d: { instance: Instance; owner: ModelAccessOwnerInput }) {
    let ruleset = await rulesetService.resolveOwner(d);

    let policy = ruleset
      ? await db.modelAccessPolicy.findUnique({
          where: { rulesetOid: ruleset.oid },
          include: modelAccessPolicyInclude
        })
      : null;

    return { owner: d.owner, ruleset, policy };
  }

  async updatePolicy(d: {
    instance: Instance;
    owner: ModelAccessOwnerInput;
    input: {
      modelDefault?: ModelAccessDefault | null;
      providerDefault?: ModelAccessDefault | null;
    };
  }) {
    let ruleset = await rulesetService.resolveOwner({ ...d, ensure: true });

    let policy = await withTransaction(async db => {
      let policy = await this.ensurePolicy(ruleset);

      return await db.modelAccessPolicy.update({
        where: { oid: policy.oid },
        data: {
          modelDefault: d.input.modelDefault,
          providerDefault: d.input.providerDefault,
          revision: { increment: 1 }
        },
        include: modelAccessPolicyInclude
      });
    });

    await rulesetService.bumpRevision({ instance: d.instance, rulesetOid: ruleset.oid });

    return { owner: d.owner, ruleset, policy };
  }

  async getRuleById(d: { instance: Pick<Instance, 'oid'>; ruleId: string }) {
    let rule = await db.modelAccessRule.findFirst({
      where: { id: d.ruleId, instanceOid: d.instance.oid },
      include: modelAccessRuleInclude
    });
    if (!rule) throw new ServiceError(notFoundError('model_access_rule', d.ruleId));

    return rule;
  }

  // Without an owner only the global rules are listed; asking for specific ids opts out.
  async listRules(d: {
    instance: Instance;
    owner?: ModelAccessOwnerInput;
    targetKinds?: ModelAccessTargetKind[];
    effects?: ModelAccessEffect[];
    search?: string;
    ids?: string[];
  }) {
    let owner = d.owner ?? (d.ids?.length ? undefined : ({ scope: 'instance' } as const));
    let ruleset = owner
      ? await rulesetService.resolveOwner({ instance: d.instance, owner })
      : undefined;
    let search = d.search?.trim();

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.modelAccessRule.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              policy: ruleset === undefined ? undefined : { rulesetOid: ruleset?.oid ?? -1n },
              targetKind: d.targetKinds?.length ? { in: d.targetKinds } : undefined,
              effect: d.effects?.length ? { in: d.effects } : undefined,
              id: d.ids?.length ? { in: d.ids } : undefined,
              OR: search
                ? [
                    { targetSlug: { contains: search, mode: 'insensitive' } },
                    { note: { contains: search, mode: 'insensitive' } }
                  ]
                : undefined
            },
            include: modelAccessRuleInclude
          })
      )
    );
  }

  // Setting a rule for a target that already has one replaces its effect and note, so pasting a
  // list twice is harmless and flipping a rule never needs a delete first.
  async setRules(d: {
    instance: Instance;
    owner: ModelAccessOwnerInput;
    inputs: ModelAccessRuleInput[];
    createdByRef?: string;
  }) {
    if (!d.inputs.length) throw badRequest('Provide at least one rule.');
    if (d.inputs.length > maxModelAccessRulesPerBatch) {
      throw badRequest(
        `A single request can set at most ${maxModelAccessRulesPerBatch} rules.`
      );
    }

    let ruleset = await rulesetService.resolveOwner({ ...d, ensure: true });
    for (let input of d.inputs) this.assertValidEnforced({ ruleset, ...input });

    let inputs = await this.canonicalizeTargets({ instance: d.instance, inputs: d.inputs });

    let result = await withTransaction(async db => {
      let policy = await this.ensurePolicy(ruleset);

      let existing = await db.modelAccessRule.findMany({
        where: {
          policyOid: policy.oid,
          OR: inputs.map(input => ({
            targetKind: input.target.kind,
            targetSlug: input.target.slug
          }))
        },
        select: {
          id: true,
          targetKind: true,
          targetSlug: true,
          effect: true,
          enforced: true,
          note: true
        }
      });
      let existingByKey = new Map(
        existing.map(rule => [`${rule.targetKind}:${rule.targetSlug}`, rule])
      );

      let newCount = inputs.filter(
        input => !existingByKey.has(`${input.target.kind}:${input.target.slug}`)
      ).length;
      let total = await db.modelAccessRule.count({ where: { policyOid: policy.oid } });
      if (total + newCount > maxModelAccessRulesPerOwner) {
        throw badRequest(`A ruleset can have at most ${maxModelAccessRulesPerOwner} rules.`);
      }

      let ruleIds: string[] = [];

      for (let input of inputs) {
        let rule = await db.modelAccessRule.upsert({
          where: {
            policyOid_targetKind_targetSlug: {
              policyOid: policy.oid,
              targetKind: input.target.kind,
              targetSlug: input.target.slug
            }
          },
          create: {
            ...getId('modelAccessRule'),
            policyOid: policy.oid,
            instanceOid: policy.instanceOid,
            targetKind: input.target.kind,
            targetSlug: input.target.slug,
            effect: input.effect,
            enforced: !!input.enforced,
            note: input.note ?? null,
            createdByRef: d.createdByRef
          },
          update: { effect: input.effect, enforced: !!input.enforced, note: input.note },
          select: { id: true }
        });
        ruleIds.push(rule.id);
      }

      await this.bumpRevision(policy);

      return { policy, ruleIds, previous: existing };
    });

    await rulesetService.bumpRevision({ instance: d.instance, rulesetOid: ruleset.oid });

    let rules = await db.modelAccessRule.findMany({
      where: { id: { in: result.ruleIds } },
      include: modelAccessRuleInclude,
      orderBy: { oid: 'asc' }
    });

    let previousById = new Map(result.previous.map(rule => [rule.id, rule]));

    return {
      owner: d.owner,
      ruleset,
      rules: rules.map(rule => ({ rule, previous: previousById.get(rule.id) ?? null }))
    };
  }

  async updateRule(d: {
    instance: Instance;
    rule: ModelAccessRule;
    input: { effect?: ModelAccessEffect; enforced?: boolean; note?: string | null };
  }) {
    let current = await db.modelAccessPolicy.findUniqueOrThrow({
      where: { oid: d.rule.policyOid },
      include: { ruleset: true }
    });
    this.assertValidEnforced({
      ruleset: current.ruleset,
      effect: d.input.effect ?? d.rule.effect,
      enforced: d.input.enforced ?? d.rule.enforced
    });

    await withTransaction(async db => {
      await db.modelAccessRule.update({
        where: { oid: d.rule.oid },
        data: { effect: d.input.effect, enforced: d.input.enforced, note: d.input.note }
      });

      await this.bumpRevision({ oid: d.rule.policyOid });
    });

    await rulesetService.bumpRevision({
      instance: d.instance,
      rulesetOid: current.rulesetOid
    });

    return await this.getRuleById({ instance: d.instance, ruleId: d.rule.id });
  }

  async deleteRules(d: { instance: Instance; ruleIds: string[] }) {
    if (!d.ruleIds.length) throw badRequest('Provide at least one rule id.');
    if (d.ruleIds.length > maxModelAccessRulesPerBatch) {
      throw badRequest(
        `A single request can delete at most ${maxModelAccessRulesPerBatch} rules.`
      );
    }

    let rules = await db.modelAccessRule.findMany({
      where: { id: { in: d.ruleIds }, instanceOid: d.instance.oid },
      include: modelAccessRuleInclude
    });

    let missing = d.ruleIds.find(id => !rules.some(rule => rule.id == id));
    if (missing) throw new ServiceError(notFoundError('model_access_rule', missing));

    let policies = await withTransaction(async db => {
      await db.modelAccessRule.deleteMany({ where: { oid: { in: rules.map(r => r.oid) } } });

      let policyOids = [...new Set(rules.map(rule => rule.policyOid))];
      return await Promise.all(policyOids.map(oid => this.bumpRevision({ oid })));
    });

    for (let policy of policies) {
      await rulesetService.bumpRevision({
        instance: d.instance,
        rulesetOid: policy.rulesetOid
      });
    }

    return rules;
  }

  async searchTargets(d: {
    instance: Pick<Instance, 'oid'>;
    query?: string;
    kinds?: ModelAccessTargetKind[];
    limit?: number;
  }) {
    let query = d.query?.trim();
    let kinds: readonly ModelAccessTargetKind[] = d.kinds?.length
      ? d.kinds
      : ['lab', 'family', 'model', 'provider', 'virtual_model'];
    let take = Math.min(d.limit ?? defaultTargetSearchLimit, maxTargetSearchLimit);
    let text = query ? { contains: query, mode: 'insensitive' as const } : undefined;

    let results: ModelAccessTargetResult[] = [];

    if (kinds.includes('lab')) {
      let labs = await db.lab.findMany({
        where: {
          removedAt: null,
          status: 'active',
          OR: text ? [{ slug: text }, { name: text }] : undefined
        },
        include: { _count: { select: { models: { where: { removedAt: null } } } } },
        orderBy: { name: 'asc' },
        take
      });

      results.push(
        ...labs.map(lab => ({
          kind: 'lab' as const,
          slug: lab.slug,
          name: lab.name,
          labSlug: lab.slug,
          logo: lab.logo,
          modelCount: lab._count.models
        }))
      );
    }

    if (kinds.includes('family')) {
      results.push(...(await this.listFamilies({ query, take })));
    }

    if (kinds.includes('model')) {
      let models = await db.model.findMany({
        where: {
          removedAt: null,
          status: { not: 'retired' },
          OR: text ? [{ slug: text }, { name: text }] : undefined
        },
        include: { lab: true },
        orderBy: [{ defaultRank: 'desc' }, { name: 'asc' }],
        take
      });

      results.push(
        ...models.map(model => ({
          kind: 'model' as const,
          slug: model.slug,
          name: model.name,
          labSlug: model.lab.slug,
          logo: model.lab.logo,
          modelCount: null
        }))
      );
    }

    if (kinds.includes('provider')) {
      let providers = await db.provider.findMany({
        where: {
          removedAt: null,
          status: 'active',
          OR: text ? [{ slug: text }, { name: text }] : undefined
        },
        include: {
          _count: {
            select: { offerings: { where: { removedAt: null, modelOid: { not: null } } } }
          }
        },
        orderBy: { name: 'asc' },
        take
      });

      results.push(
        ...providers.map(provider => ({
          kind: 'provider' as const,
          slug: provider.slug,
          name: provider.name,
          labSlug: null,
          logo: provider.logo,
          modelCount: provider._count.offerings
        }))
      );
    }

    if (kinds.includes('virtual_model')) {
      let virtualModels = await db.virtualModel.findMany({
        where: {
          instanceOid: d.instance.oid,
          archivedAt: null,
          OR: text ? [{ slug: text }, { name: text }] : undefined
        },
        orderBy: { name: 'asc' },
        take
      });

      results.push(
        ...virtualModels.map(virtualModel => ({
          kind: 'virtual_model' as const,
          slug: virtualModel.slug,
          name: virtualModel.name,
          labSlug: null,
          logo: null,
          modelCount: null
        }))
      );
    }

    return results;
  }

  // Shows how a request for `model` would be decided for a token, ruleset by ruleset, including
  // which of the model's providers stay reachable. Mirrors the checks routing makes.
  async evaluateForToken(d: { instance: Instance; tokenId: string; model: string }) {
    let token = await db.gatewayToken.findFirst({
      where: { id: d.tokenId, instanceOid: d.instance.oid, kind: 'standard' },
      include: principalInclude
    });
    if (!token) throw new ServiceError(notFoundError('gateway_token', d.tokenId));

    let model = await this.findModel(d.model);
    if (!model) throw new ServiceError(notFoundError('model', d.model));

    let rules = effectiveRulesFor({
      instanceId: d.instance.id,
      tokenId: token.id,
      consumerRef: token.consumer?.ref ?? null,
      reaches: rulesetReaches({
        globalRuleset: token.instance.rulesets[0] ?? null,
        token,
        consumer: token.consumer
      })
    });
    let chain = await loadModelAccessChain(rules.modelAccess);

    let modelDecision = evaluateModelAccess(chain, {
      slug: model.slug,
      labSlug: model.lab.slug,
      familySlug: model.familySlug
    });

    let providers = uniqueBy(
      model.offerings.map(offering => offering.provider),
      provider => provider.slug
    ).map(provider => ({
      provider,
      decision: evaluateProviderAccess(chain, provider.slug)
    }));

    return {
      token,
      model,
      rulesets: rules.rulesets,
      allowed: modelDecision.allowed && providers.some(p => p.decision.allowed),
      modelDecision,
      providers
    };
  }

  private async findModel(name: string) {
    let include = {
      lab: true,
      offerings: { where: { removedAt: null }, include: { provider: true } }
    } as const;

    let bySlug = await db.model.findFirst({
      where: { slug: name, removedAt: null },
      include
    });
    if (bySlug) return bySlug;

    let alias = await db.modelAlias.findFirst({
      where: { removedAt: null, OR: [{ raw: name }, { key: name.toLowerCase() }] },
      select: { modelOid: true }
    });
    if (!alias) return null;

    return await db.model.findFirst({
      where: { oid: alias.modelOid, removedAt: null },
      include
    });
  }

  private async listFamilies(d: { query?: string; take: number }) {
    let text = d.query ? { contains: d.query, mode: 'insensitive' as const } : undefined;

    let matches = await db.model.groupBy({
      by: ['familySlug'],
      where: {
        removedAt: null,
        familySlug: text ? text : { not: null },
        status: { not: 'retired' }
      },
      _count: { _all: true },
      orderBy: { familySlug: 'asc' },
      take: d.take
    });

    let slugs = matches.map(match => match.familySlug!).filter(Boolean);
    if (!slugs.length) return [];

    let models = await db.model.findMany({
      where: { familySlug: { in: slugs }, removedAt: null, status: { not: 'retired' } },
      select: { familySlug: true, name: true, lab: { select: { slug: true, logo: true } } }
    });

    return matches.map(match => {
      let members = models.filter(model => model.familySlug == match.familySlug);

      return {
        kind: 'family' as const,
        slug: match.familySlug!,
        name: familyDisplayName(
          match.familySlug!,
          members.map(model => model.name)
        ),
        labSlug: members[0]?.lab.slug ?? null,
        logo: members[0]?.lab.logo ?? null,
        modelCount: match._count._all
      };
    });
  }

  // Rules are stored under the catalog's own slug, so lookups at request time are exact. A target
  // that is not in the catalog is rejected rather than stored as a rule that can never match.
  private async canonicalizeTargets(d: {
    instance: Pick<Instance, 'oid'>;
    inputs: ModelAccessRuleInput[];
  }) {
    let inputs = d.inputs;
    let byKind = (kind: ModelAccessTargetKind) =>
      inputs.filter(input => input.target.kind == kind).map(input => input.target.slug);
    let insensitiveIn = (slugs: string[]) =>
      slugs.map(slug => ({ equals: slug, mode: 'insensitive' as const }));

    let [labs, models, families, providers, virtualModels] = await Promise.all([
      byKind('lab').length
        ? db.lab.findMany({
            where: { OR: insensitiveIn(byKind('lab')).map(slug => ({ slug })) },
            select: { slug: true }
          })
        : [],
      byKind('model').length
        ? db.model.findMany({
            where: { OR: insensitiveIn(byKind('model')).map(slug => ({ slug })) },
            select: { slug: true }
          })
        : [],
      byKind('family').length
        ? db.model.findMany({
            where: { OR: insensitiveIn(byKind('family')).map(familySlug => ({ familySlug })) },
            select: { familySlug: true },
            distinct: ['familySlug']
          })
        : [],
      byKind('provider').length
        ? db.provider.findMany({
            where: { OR: insensitiveIn(byKind('provider')).map(slug => ({ slug })) },
            select: { slug: true }
          })
        : [],
      byKind('virtual_model').length
        ? db.virtualModel.findMany({
            where: {
              instanceOid: d.instance.oid,
              archivedAt: null,
              OR: insensitiveIn(byKind('virtual_model')).map(slug => ({ slug }))
            },
            select: { slug: true }
          })
        : []
    ]);

    let known: Record<ModelAccessTargetKind, Map<string, string>> = {
      lab: new Map(labs.map(lab => [lab.slug.toLowerCase(), lab.slug])),
      model: new Map(models.map(model => [model.slug.toLowerCase(), model.slug])),
      family: new Map(
        families.map(family => [family.familySlug!.toLowerCase(), family.familySlug!])
      ),
      provider: new Map(
        providers.map(provider => [provider.slug.toLowerCase(), provider.slug])
      ),
      virtual_model: new Map(
        virtualModels.map(virtualModel => [virtualModel.slug.toLowerCase(), virtualModel.slug])
      )
    };

    let unknown: ModelAccessTarget[] = [];
    let seen = new Map<string, ModelAccessRuleInput & { target: ModelAccessTarget }>();

    for (let input of inputs) {
      let slug = known[input.target.kind].get(input.target.slug.toLowerCase());
      if (!slug) {
        unknown.push(input.target);
        continue;
      }

      seen.set(`${input.target.kind}:${slug}`, {
        ...input,
        target: { kind: input.target.kind, slug }
      });
    }

    if (unknown.length) {
      let list = unknown
        .slice(0, 5)
        .map(target => `${target.kind} "${target.slug}"`)
        .join(', ');

      throw badRequest(
        `Unknown ${unknown.length == 1 ? 'target' : 'targets'}: ${list}${unknown.length > 5 ? ', …' : ''}.`
      );
    }

    return [...seen.values()];
  }

  // Enforcing an allow would mean nothing could block the target, so only blocks can be enforced.
  private assertValidEnforced(d: {
    ruleset: Pick<Ruleset, 'kind'>;
    effect: ModelAccessEffect;
    enforced?: boolean;
  }) {
    if (!d.enforced) return;

    if (d.effect != 'block') throw badRequest('Only block rules can be enforced.');
    rulesetService.assertCanEnforce({ kind: d.ruleset.kind, enforced: true });
  }

  private async ensurePolicy(ruleset: Pick<Ruleset, 'oid' | 'instanceOid'>) {
    return await db.modelAccessPolicy.upsert({
      where: { rulesetOid: ruleset.oid },
      create: {
        ...getId('modelAccessPolicy'),
        rulesetOid: ruleset.oid,
        instanceOid: ruleset.instanceOid
      },
      update: {}
    });
  }

  private async bumpRevision(policy: Pick<ModelAccessPolicy, 'oid'>) {
    return await withTransaction(
      async db =>
        await db.modelAccessPolicy.update({
          where: { oid: policy.oid },
          data: { revision: { increment: 1 } }
        })
    );
  }
}

let uniqueBy = <T>(items: T[], key: (item: T) => string) => {
  let seen = new Map<string, T>();
  for (let item of items) if (!seen.has(key(item))) seen.set(key(item), item);

  return [...seen.values()];
};

export let modelAccessService = Service.create(
  'modelAccessService',
  () => new ModelAccessServiceImpl()
).build();
