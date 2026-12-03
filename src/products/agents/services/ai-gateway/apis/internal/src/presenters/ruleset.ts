import type {
  Consumer,
  ConsumerGroup,
  GatewayToken,
  ModelAccessPolicy,
  Ruleset,
  RulesetAssignment
} from '@mtsrc/ai-gateway-db';
import type { EffectiveRules } from '@mtsrc/ai-gateway-spec';

export type RulesetWithOwner = Ruleset & {
  ownerToken: Pick<GatewayToken, 'id' | 'name'> | null;
  ownerConsumer: Pick<Consumer, 'ref' | 'name'> | null;
};

export let rulesetOwnerScope = (ruleset: RulesetWithOwner) =>
  ruleset.kind == 'global'
    ? ('instance' as const)
    : ruleset.ownerToken
      ? ('token' as const)
      : ruleset.ownerConsumer
        ? ('consumer' as const)
        : ('ruleset' as const);

// Flattens who a limit or rule belongs to into the fields list views filter and group by.
export let rulesetOwnerFields = (ruleset: RulesetWithOwner) => ({
  scope: rulesetOwnerScope(ruleset),
  ruleset: { id: ruleset.id, kind: ruleset.kind, name: ruleset.name },
  token: ruleset.ownerToken
    ? { id: ruleset.ownerToken.id, name: ruleset.ownerToken.name }
    : null,
  consumerRef: ruleset.ownerConsumer?.ref ?? null
});

export let rulesetPresenter = (
  ruleset: RulesetWithOwner & {
    modelAccessPolicy: (ModelAccessPolicy & { _count: { rules: number } }) | null;
    _count: { limits: number; assignments: number };
  }
) => ({
  object: 'ai_gateway#ruleset',

  id: ruleset.id,
  kind: ruleset.kind,
  name: ruleset.name,
  description: ruleset.description,
  priority: ruleset.priority,
  revision: ruleset.revision,

  owner: {
    scope: rulesetOwnerScope(ruleset),
    token: ruleset.ownerToken
      ? { id: ruleset.ownerToken.id, name: ruleset.ownerToken.name }
      : null,
    consumer: ruleset.ownerConsumer
      ? { ref: ruleset.ownerConsumer.ref, name: ruleset.ownerConsumer.name }
      : null
  },

  config: ruleset.config,
  modelAccess: {
    modelDefault: ruleset.modelAccessPolicy?.modelDefault ?? null,
    providerDefault: ruleset.modelAccessPolicy?.providerDefault ?? null,
    ruleCount: ruleset.modelAccessPolicy?._count.rules ?? 0
  },
  limitCount: ruleset._count.limits,
  assignmentCount: ruleset._count.assignments,

  createdByRef: ruleset.createdByRef,
  archivedAt: ruleset.archivedAt,
  createdAt: ruleset.createdAt,
  updatedAt: ruleset.updatedAt
});

export let rulesetAssignmentPresenter = (
  assignment: RulesetAssignment & {
    ruleset: Pick<Ruleset, 'id' | 'kind' | 'name' | 'priority'>;
    consumerGroup: Pick<ConsumerGroup, 'id' | 'ref' | 'name'> | null;
    consumer: Pick<Consumer, 'ref' | 'name'> | null;
    token: Pick<GatewayToken, 'id' | 'name'> | null;
  }
) => ({
  object: 'ai_gateway#ruleset_assignment',

  id: assignment.id,
  ruleset: {
    id: assignment.ruleset.id,
    kind: assignment.ruleset.kind,
    name: assignment.ruleset.name,
    priority: assignment.ruleset.priority
  },
  subject: {
    kind: assignment.subjectKind,
    consumerGroup: assignment.consumerGroup
      ? {
          id: assignment.consumerGroup.id,
          ref: assignment.consumerGroup.ref,
          name: assignment.consumerGroup.name
        }
      : null,
    consumer: assignment.consumer
      ? { ref: assignment.consumer.ref, name: assignment.consumer.name }
      : null,
    token: assignment.token ? { id: assignment.token.id, name: assignment.token.name } : null
  },

  createdByRef: assignment.createdByRef,
  createdAt: assignment.createdAt
});

export let effectiveRulesPresenter = (rules: EffectiveRules) => ({
  object: 'ai_gateway#effective_rules',

  rulesets: rules.rulesets,
  guardrails: rules.guardrails?.policy ?? null,
  responseCache: rules.responseCache,
  promptCaching: rules.promptCaching,
  data: rules.data,
  limits: rules.limits.map(scope => ({
    scope: scope.scope,
    scopeId: scope.scopeId,
    limits: scope.limits
  })),
  sources: rules.sources
});
