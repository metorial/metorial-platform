import type {
  ModelAccessDefault,
  ModelAccessEffect,
  ModelAccessTargetKind,
  RulesetTier
} from '@mtsrc/ai-gateway-spec';

export type CompiledModelAccessRule = {
  id: string;
  effect: ModelAccessEffect;
  enforced: boolean;
};

export type CompiledModelAccessPolicy = {
  id: string;
  modelDefault: ModelAccessDefault | null;
  providerDefault: ModelAccessDefault | null;
  rules: Record<ModelAccessTargetKind, Record<string, CompiledModelAccessRule>>;
};

// A compiled policy as it applies to one request: the same ruleset can sit in a different tier
// for different principals, so the tier comes from the principal, not the cached policy.
export type ModelAccessChainLink = CompiledModelAccessPolicy & {
  rulesetId: string;
  tier: RulesetTier;
};

export type ModelAccessSubject = {
  slug: string;
  labSlug: string;
  familySlug?: string | null;
};

export type ModelAccessMatch = CompiledModelAccessRule & {
  kind: ModelAccessTargetKind;
  slug: string;
};

// What one ruleset would say about the request on its own, used to explain a decision.
export type ModelAccessStep = {
  policyId: string;
  rulesetId: string;
  tier: RulesetTier;
  rule: ModelAccessMatch | null;
  default: ModelAccessDefault | null;
  allowed: boolean | null;
};

export type ModelAccessDecision = {
  allowed: boolean;
  enforced: boolean;
  decidedBy: ModelAccessStep | null;
  blockedBy: ModelAccessStep | null;
  steps: ModelAccessStep[];
};

export let compileModelAccessPolicy = (d: {
  id: string;
  modelDefault: ModelAccessDefault | null;
  providerDefault: ModelAccessDefault | null;
  rules: {
    id: string;
    targetKind: ModelAccessTargetKind;
    targetSlug: string;
    effect: ModelAccessEffect;
    enforced: boolean;
  }[];
}): CompiledModelAccessPolicy => {
  let rules: CompiledModelAccessPolicy['rules'] = {
    lab: {},
    family: {},
    model: {},
    provider: {},
    virtual_model: {}
  };

  for (let rule of d.rules) {
    rules[rule.targetKind][rule.targetSlug.toLowerCase()] = {
      id: rule.id,
      effect: rule.effect,
      enforced: rule.enforced && rule.effect == 'block'
    };
  }

  return {
    id: d.id,
    modelDefault: d.modelDefault,
    providerDefault: d.providerDefault,
    rules
  };
};

let lookup = (
  policy: CompiledModelAccessPolicy,
  kind: ModelAccessTargetKind,
  slug: string | null | undefined
): ModelAccessMatch | null => {
  if (!slug) return null;

  let rule = policy.rules[kind]?.[slug.toLowerCase()];
  return rule ? { ...rule, kind, slug } : null;
};

type Target = { lookups: [ModelAccessTargetKind, string | null | undefined][] };

let modelTarget = (model: ModelAccessSubject): Target => ({
  lookups: [
    ['model', model.slug],
    ['family', model.familySlug],
    ['lab', model.labSlug]
  ]
});

let step = (
  link: ModelAccessChainLink,
  rule: ModelAccessMatch | null,
  fallback: ModelAccessDefault | null
): ModelAccessStep => ({
  policyId: link.id,
  rulesetId: link.rulesetId,
  tier: link.tier,
  rule,
  default: fallback,
  allowed: rule ? rule.effect == 'allow' : fallback ? fallback == 'allow' : null
});

// 1. Any enforced block that matches decides, wherever it sits in the chain.
// 2. Otherwise the closest ruleset with a rule for the target decides; within a ruleset a model rule
//    beats a family rule, which beats a lab rule.
// 3. Otherwise the closest ruleset with a default decides; with none, the request is allowed.
let evaluate = (
  chain: ModelAccessChainLink[],
  target: Target,
  defaultOf: (link: ModelAccessChainLink) => ModelAccessDefault | null
): ModelAccessDecision => {
  let steps = chain.map(link => {
    let rule = target.lookups.reduce<ModelAccessMatch | null>(
      (found, [kind, slug]) => found ?? lookup(link, kind, slug),
      null
    );
    return step(link, rule, defaultOf(link));
  });

  let finish = (decidedBy: ModelAccessStep | null, enforced: boolean) => {
    let allowed = decidedBy?.allowed ?? true;
    return { allowed, enforced, decidedBy, blockedBy: allowed ? null : decidedBy, steps };
  };

  for (let [index, link] of chain.entries()) {
    let enforcedRule = target.lookups
      .map(([kind, slug]) => lookup(link, kind, slug))
      .find(rule => rule?.enforced);

    if (enforcedRule)
      return finish({ ...steps[index]!, rule: enforcedRule, allowed: false }, true);
  }

  let ruled = steps.find(item => item.rule);
  if (ruled) return finish(ruled, false);

  return finish(steps.find(item => item.default) ?? null, false);
};

export let evaluateModelAccess = (chain: ModelAccessChainLink[], model: ModelAccessSubject) =>
  evaluate(chain, modelTarget(model), link => link.modelDefault);

export let evaluateProviderAccess = (chain: ModelAccessChainLink[], providerSlug: string) =>
  evaluate(chain, { lookups: [['provider', providerSlug]] }, link => link.providerDefault);

// Virtual models have no default of their own: without a rule anywhere they are allowed, and each
// target they route to is still checked as a model and provider.
export let evaluateVirtualModelAccess = (chain: ModelAccessChainLink[], slug: string) =>
  evaluate(chain, { lookups: [['virtual_model', slug]] }, () => null);
