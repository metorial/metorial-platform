import type {
  DashboardInstanceAiGatewayModelAccessEvaluateOutput,
  DashboardInstanceAiGatewayModelAccessGetPolicyOutput,
  DashboardInstanceAiGatewayModelAccessRulesGetOutput,
  DashboardInstanceAiGatewayModelAccessSearchTargetsOutput
} from '@metorial/dashboard-sdk';

export type ModelAccessRule = DashboardInstanceAiGatewayModelAccessRulesGetOutput;

export type ModelAccessPolicy = DashboardInstanceAiGatewayModelAccessGetPolicyOutput;

export type ModelAccessTarget =
  DashboardInstanceAiGatewayModelAccessSearchTargetsOutput['items'][number];

export type ModelAccessEvaluation = DashboardInstanceAiGatewayModelAccessEvaluateOutput;

export type ModelAccessTargetKind = ModelAccessRule['target']['kind'];

export type ModelAccessEffect = ModelAccessRule['effect'];

export type ModelAccessOwner =
  | { scope: 'instance' }
  | { scope: 'token'; tokenId: string }
  | { scope: 'consumer'; consumerId: string }
  | { scope: 'ruleset'; rulesetId: string };

export let targetKinds: ModelAccessTargetKind[] = [
  'lab',
  'family',
  'model',
  'virtual_model',
  'provider'
];

export let targetKindLabels: Record<ModelAccessTargetKind, string> = {
  lab: 'Lab',
  family: 'Family',
  model: 'Model',
  virtual_model: 'Virtual Model',
  provider: 'Provider'
};

export let targetKindPluralLabels: Record<ModelAccessTargetKind, string> = {
  lab: 'Labs',
  family: 'Families',
  model: 'Models',
  virtual_model: 'Virtual Models',
  provider: 'Providers'
};

export let targetKey = (target: { kind: ModelAccessTargetKind; slug: string }) =>
  `${target.kind}:${target.slug}`;

let kindAliases: Record<string, ModelAccessTargetKind> = {
  lab: 'lab',
  labs: 'lab',
  family: 'family',
  families: 'family',
  model: 'model',
  models: 'model',
  virtual_model: 'virtual_model',
  'virtual-model': 'virtual_model',
  vm: 'virtual_model',
  provider: 'provider',
  providers: 'provider'
};

// Each line is a slug, optionally prefixed with its kind (`provider:bedrock`). Bare slugs are
// treated as models, since that is what people copy from request logs and model lists.
export let parseTargetList = (text: string) => {
  let targets: { kind: ModelAccessTargetKind; slug: string }[] = [];
  let seen = new Set<string>();

  for (let raw of text.split(/[\n,]+/)) {
    let line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    let separator = line.indexOf(':');
    let prefix =
      separator > 0 ? kindAliases[line.slice(0, separator).trim().toLowerCase()] : undefined;

    let target = prefix
      ? { kind: prefix, slug: line.slice(separator + 1).trim() }
      : { kind: 'model' as const, slug: line };
    if (!target.slug || seen.has(targetKey(target))) continue;

    seen.add(targetKey(target));
    targets.push(target);
  }

  return targets;
};

export let describeDefault = (kind: 'model' | 'provider', value: ModelAccessEffect) =>
  kind == 'model'
    ? value == 'allow'
      ? 'Every model is allowed unless a rule blocks it.'
      : 'Only models a rule allows can be used.'
    : value == 'allow'
      ? 'Every provider is allowed unless a rule blocks it.'
      : 'Only providers a rule allows can serve requests.';

export let ownerFilter = (owner: ModelAccessOwner) =>
  owner.scope == 'instance'
    ? { scope: 'instance' as const }
    : owner.scope == 'token'
      ? { tokenId: owner.tokenId }
      : owner.scope == 'consumer'
        ? { consumerId: owner.consumerId }
        : { rulesetId: owner.rulesetId };
