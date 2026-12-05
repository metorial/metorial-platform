import type {
  Consumer,
  GatewayToken,
  Instance,
  Limit,
  ModelAccessPolicy,
  Organization,
  Project,
  Ruleset
} from '@mtsrc/ai-gateway-db';
import {
  buildRulesetChain,
  resolveEffectiveRules,
  type RulesetReach,
  type RulesetSource
} from '@mtsrc/ai-gateway-module-rules';
import {
  consumerLimitScopeId,
  resolveInstanceSettings,
  toGatewayLimit,
  type EffectiveRules,
  type GatewayPrincipal,
  type RulesetTier
} from '@mtsrc/ai-gateway-spec';

export let rulesetInclude = {
  modelAccessPolicy: { select: { id: true, revision: true } },
  limits: { orderBy: { oid: 'asc' } }
} as const;

let activeAssignments = {
  where: { ruleset: { archivedAt: null } },
  include: { ruleset: { include: rulesetInclude } }
} as const;

export let globalRulesetInclude = {
  where: { kind: 'global' },
  include: rulesetInclude
} as const;

export let principalInclude = {
  organization: true,
  customRuleset: { include: rulesetInclude },
  rulesetAssignments: activeAssignments,
  instance: {
    include: {
      project: true,
      rulesets: globalRulesetInclude
    }
  },
  consumer: {
    include: {
      customRuleset: { include: rulesetInclude },
      rulesetAssignments: activeAssignments,
      groupMemberships: {
        where: { group: { deletedAt: null } },
        include: { group: { include: { assignments: activeAssignments } } }
      }
    }
  }
} as const;

export type RulesetForPrincipal = Ruleset & {
  modelAccessPolicy: Pick<ModelAccessPolicy, 'id' | 'revision'> | null;
  limits: Limit[];
};

type AssignmentForPrincipal = { id: string; ruleset: RulesetForPrincipal };

export type ConsumerForPrincipal = Consumer & {
  customRuleset: RulesetForPrincipal | null;
  rulesetAssignments: AssignmentForPrincipal[];
  groupMemberships: { group: { assignments: AssignmentForPrincipal[] } }[];
};

export type GatewayTokenForPrincipal = GatewayToken & {
  organization: Organization;
  customRuleset: RulesetForPrincipal | null;
  rulesetAssignments: AssignmentForPrincipal[];
  instance: Instance & { project: Project; rulesets: RulesetForPrincipal[] };
  consumer: ConsumerForPrincipal | null;
};

export let rulesetSource = (ruleset: RulesetForPrincipal): RulesetSource => ({
  id: ruleset.id,
  kind: ruleset.kind,
  name: ruleset.name,
  priority: ruleset.priority,
  revision: ruleset.revision,
  config: ruleset.config,
  modelAccessPolicy: ruleset.modelAccessPolicy,
  limits: ruleset.limits.map(toGatewayLimit)
});

let reach = (
  ruleset: RulesetForPrincipal,
  tier: RulesetTier,
  groupAssignmentId?: string
): RulesetReach => ({ ruleset: rulesetSource(ruleset), tier, groupAssignmentId });

export let rulesetReaches = (d: {
  globalRuleset: RulesetForPrincipal | null;
  token?: Pick<GatewayTokenForPrincipal, 'customRuleset' | 'rulesetAssignments'> | null;
  consumer?: ConsumerForPrincipal | null;
}): RulesetReach[] => [
  ...(d.token?.customRuleset ? [reach(d.token.customRuleset, 'token')] : []),
  ...(d.token?.rulesetAssignments ?? []).map(item => reach(item.ruleset, 'token')),
  ...(d.consumer?.customRuleset ? [reach(d.consumer.customRuleset, 'consumer')] : []),
  ...(d.consumer?.rulesetAssignments ?? []).map(item => reach(item.ruleset, 'consumer')),
  ...(d.consumer?.groupMemberships ?? []).flatMap(membership =>
    membership.group.assignments.map(item => reach(item.ruleset, 'group', item.id))
  ),
  ...(d.globalRuleset ? [reach(d.globalRuleset, 'global')] : [])
];

export let effectiveRulesFor = (d: {
  instanceId: string;
  tokenId: string;
  consumerRef: string | null;
  reaches: RulesetReach[];
}): EffectiveRules =>
  resolveEffectiveRules(buildRulesetChain(d.reaches), {
    instanceId: d.instanceId,
    tokenId: d.tokenId,
    consumerScopeId: d.consumerRef
      ? consumerLimitScopeId({ instanceId: d.instanceId, consumerRef: d.consumerRef })
      : null
  });

export let isTokenScopeArchived = (d: GatewayTokenForPrincipal) =>
  !!(d.organization.archivedAt || d.instance.project.archivedAt || d.instance.archivedAt);

export let projectRestrictions = (
  project: Pick<
    Project,
    'disabledAt' | 'disabledReason' | 'billingRestrictedAt' | 'billingRestrictionReason'
  >
) => ({
  disabled: project.disabledAt ? { reason: project.disabledReason } : null,
  billingRestriction: project.billingRestrictedAt
    ? { reason: project.billingRestrictionReason }
    : null
});

export let tokenPrincipal = (gatewayToken: GatewayTokenForPrincipal): GatewayPrincipal => ({
  token: {
    id: gatewayToken.id,
    kind: gatewayToken.kind,
    consumerRef: gatewayToken.consumer?.ref ?? null,
    metadata: gatewayToken.metadata,
    playground:
      gatewayToken.kind == 'playground'
        ? { ...gatewayToken.playground, actorRef: gatewayToken.createdByRef }
        : null
  },
  consumer: gatewayToken.consumer ? { ref: gatewayToken.consumer.ref } : null,

  organization: { id: gatewayToken.organization.id, ref: gatewayToken.organization.ref },
  project: {
    id: gatewayToken.instance.project.id,
    ref: gatewayToken.instance.project.ref,
    platformLimits: gatewayToken.instance.project.platformLimits,
    ...projectRestrictions(gatewayToken.instance.project)
  },
  instance: {
    id: gatewayToken.instance.id,
    ref: gatewayToken.instance.ref,
    logRetentionDays: gatewayToken.instance.logRetentionDays,
    settings: resolveInstanceSettings(gatewayToken.instance.settings)
  },

  rules: effectiveRulesFor({
    instanceId: gatewayToken.instance.id,
    tokenId: gatewayToken.id,
    consumerRef: gatewayToken.consumer?.ref ?? null,
    reaches: rulesetReaches({
      globalRuleset: gatewayToken.instance.rulesets[0] ?? null,
      token: gatewayToken,
      consumer: gatewayToken.consumer
    })
  })
});
