import type { ModelAccessPolicy, ModelAccessRule, Ruleset } from '@mtsrc/ai-gateway-db';
import type {
  ModelAccessDecision,
  ModelAccessOwnerInput,
  ModelAccessStep,
  ModelAccessTargetResult
} from '@mtsrc/ai-gateway-module-access';
import { rulesetOwnerFields, type RulesetWithOwner } from './ruleset';

type PolicyOwner = { ruleset: RulesetWithOwner };

let ownerFields = (policy: PolicyOwner) => rulesetOwnerFields(policy.ruleset);

export let modelAccessRulePresenter = (
  rule: ModelAccessRule & { policy: ModelAccessPolicy & PolicyOwner }
) => ({
  object: 'ai_gateway#model_access_rule',

  id: rule.id,
  ...ownerFields(rule.policy),

  target: { kind: rule.targetKind, slug: rule.targetSlug },
  effect: rule.effect,
  enforced: rule.enforced,
  note: rule.note,

  createdByRef: rule.createdByRef,
  createdAt: rule.createdAt,
  updatedAt: rule.updatedAt
});

export let modelAccessPolicyPresenter = (d: {
  owner: ModelAccessOwnerInput;
  ruleset: Pick<Ruleset, 'id' | 'kind'> | null;
  policy: (ModelAccessPolicy & PolicyOwner & { _count: { rules: number } }) | null;
}) => ({
  object: 'ai_gateway#model_access_policy',

  id: d.policy?.id ?? null,
  scope: d.owner.scope,
  rulesetId: d.ruleset?.id ?? (d.owner.scope == 'ruleset' ? d.owner.rulesetId : null),
  tokenId: d.owner.scope == 'token' ? d.owner.tokenId : null,
  consumerRef: d.owner.scope == 'consumer' ? d.owner.consumerRef : null,

  modelDefault: d.policy?.modelDefault ?? null,
  providerDefault: d.policy?.providerDefault ?? null,
  ruleCount: d.policy?._count.rules ?? 0,

  createdAt: d.policy?.createdAt ?? null,
  updatedAt: d.policy?.updatedAt ?? null
});

export let modelAccessTargetPresenter = (target: ModelAccessTargetResult) => ({
  object: 'ai_gateway#model_access_target',

  kind: target.kind,
  slug: target.slug,
  name: target.name,
  labSlug: target.labSlug,
  logo: target.logo,
  modelCount: target.modelCount
});

let stepPresenter = (step: ModelAccessStep) => ({
  policyId: step.policyId,
  rulesetId: step.rulesetId,
  tier: step.tier,
  allowed: step.allowed,
  rule: step.rule
    ? {
        id: step.rule.id,
        target: { kind: step.rule.kind, slug: step.rule.slug },
        effect: step.rule.effect,
        enforced: step.rule.enforced
      }
    : null,
  default: step.default
});

let decisionPresenter = (decision: ModelAccessDecision) => ({
  allowed: decision.allowed,
  enforced: decision.enforced,
  steps: decision.steps.map(stepPresenter),
  decidedBy: decision.decidedBy ? stepPresenter(decision.decidedBy) : null,
  blockedBy: decision.blockedBy ? stepPresenter(decision.blockedBy) : null
});

export let modelAccessEvaluationPresenter = (d: {
  model: {
    slug: string;
    name: string;
    familySlug: string | null;
    lab: { slug: string; name: string };
  };
  allowed: boolean;
  modelDecision: ModelAccessDecision;
  providers: { provider: { slug: string; name: string }; decision: ModelAccessDecision }[];
}) => ({
  object: 'ai_gateway#model_access_evaluation',

  model: {
    slug: d.model.slug,
    name: d.model.name,
    familySlug: d.model.familySlug,
    lab: { slug: d.model.lab.slug, name: d.model.lab.name }
  },
  allowed: d.allowed,
  modelDecision: decisionPresenter(d.modelDecision),
  providers: d.providers.map(entry => ({
    slug: entry.provider.slug,
    name: entry.provider.name,
    ...decisionPresenter(entry.decision)
  }))
});
