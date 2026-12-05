import type {
  AuditAiGatewayAlertRecipient,
  AuditAiGatewayConfig,
  AuditAiGatewayInferenceLog,
  AuditAiGatewayLimit,
  AuditAiGatewayLimitAlert,
  AuditAiGatewayLogDrain,
  AuditAiGatewayModelAccessPolicy,
  AuditAiGatewayModelAccessRule,
  AuditAiGatewayProviderConnection,
  AuditAiGatewayRuleset,
  AuditAiGatewayRulesetAssignment,
  AuditAiGatewayToken,
  AuditAiGatewayVirtualModel
} from '@metorial/fabric';
import type {
  AiGatewayInstance,
  AiGatewayLimit,
  AiGatewayLimitAlert,
  AiGatewayLogDrain,
  AiGatewayModelAccessPolicy,
  AiGatewayModelAccessRule,
  AiGatewayProviderConnection,
  AiGatewayRuleset,
  AiGatewayRulesetAssignment,
  AiGatewayToken,
  AiGatewayVirtualModel
} from './client';

export let toAuditLimit = (limit: AiGatewayLimit): AuditAiGatewayLimit => ({
  id: limit.id,
  name: limit.name,
  scope: limit.scope,
  rulesetId: limit.ruleset.id,
  rulesetName: limit.ruleset.name,
  tokenId: limit.token?.id ?? null,
  consumerId: limit.consumerRef,
  metric: limit.metric,
  amount: limit.amount,
  interval: limit.interval,
  mode: limit.mode,
  pool: limit.pool,
  enforced: limit.enforced
});

export let toAuditModelAccessRule = (
  rule: Pick<
    AiGatewayModelAccessRule,
    | 'id'
    | 'scope'
    | 'ruleset'
    | 'token'
    | 'consumerRef'
    | 'target'
    | 'effect'
    | 'enforced'
    | 'note'
  >
): AuditAiGatewayModelAccessRule => ({
  id: rule.id,
  scope: rule.scope,
  rulesetId: rule.ruleset.id,
  rulesetName: rule.ruleset.name,
  tokenId: rule.token?.id ?? null,
  consumerId: rule.consumerRef,
  targetKind: rule.target.kind,
  targetSlug: rule.target.slug,
  effect: rule.effect,
  enforced: rule.enforced,
  note: rule.note
});

export let toAuditModelAccessPolicy = (
  policy: AiGatewayModelAccessPolicy
): AuditAiGatewayModelAccessPolicy => ({
  id: policy.id,
  scope: policy.scope,
  rulesetId: policy.rulesetId,
  rulesetName: null,
  tokenId: policy.tokenId,
  consumerId: policy.consumerRef,
  modelDefault: policy.modelDefault,
  providerDefault: policy.providerDefault
});

export let toAuditLimitAlert = (alert: AiGatewayLimitAlert): AuditAiGatewayLimitAlert => ({
  id: alert.id,
  name: alert.name,
  limitId: alert.limitId,
  scope: alert.scope,
  thresholds: alert.thresholds,
  enabled: alert.enabled
});

export let toAuditAlertRecipient = (recipient: {
  id: string;
  limitAlertId: string | null;
  memberRef: string;
}): AuditAiGatewayAlertRecipient => ({
  id: recipient.id,
  limitAlertId: recipient.limitAlertId,
  memberId: recipient.memberRef
});

// The secret never reaches the audit log; config holds no secret values by construction.
export let toAuditLogDrain = (logDrain: AiGatewayLogDrain): AuditAiGatewayLogDrain => ({
  id: logDrain.id,
  name: logDrain.name,
  provider: logDrain.provider,
  config: logDrain.config as Record<string, unknown>,
  secretHint: logDrain.secretHint,
  filter: logDrain.filter as Record<string, unknown>,
  includeContent: logDrain.includeContent,
  status: logDrain.status
});

export let toAuditInferenceLog = (log: {
  id: string;
  requested_model: string;
  status: string;
}): AuditAiGatewayInferenceLog => ({
  id: log.id,
  requestedModel: log.requested_model,
  status: log.status
});

export let toAuditConfig = (instance: AiGatewayInstance): AuditAiGatewayConfig => ({
  logRetentionDays: instance.logRetentionDays,
  settings: instance.settings
});

export let toAuditToken = (token: AiGatewayToken): AuditAiGatewayToken => ({
  id: token.id,
  name: token.name,
  consumerRef: token.consumerRef,
  expiresAt: token.expiresAt,
  revokedAt: token.revokedAt
});

export let toAuditProviderConnection = (
  connection: AiGatewayProviderConnection
): AuditAiGatewayProviderConnection => ({
  id: connection.id,
  name: connection.name,
  providerSlug: connection.provider.slug,
  status: connection.status,
  priority: connection.priority
});

export let toAuditVirtualModel = (
  virtualModel: AiGatewayVirtualModel
): AuditAiGatewayVirtualModel => ({
  id: virtualModel.id,
  slug: virtualModel.slug,
  name: virtualModel.name,
  versionId: virtualModel.currentVersion?.id ?? null,
  versionNumber: virtualModel.currentVersion?.number ?? null
});

export let toAuditRuleset = (ruleset: AiGatewayRuleset): AuditAiGatewayRuleset => ({
  id: ruleset.id,
  kind: ruleset.kind,
  name: ruleset.name,
  description: ruleset.description,
  priority: ruleset.priority,
  config: ruleset.config as Record<string, unknown>
});

export let toAuditRulesetAssignment = (
  assignment: AiGatewayRulesetAssignment
): AuditAiGatewayRulesetAssignment => {
  let { subject } = assignment;

  return {
    id: assignment.id,
    rulesetId: assignment.ruleset.id,
    rulesetName: assignment.ruleset.name,
    subjectKind: subject.kind,
    subjectId: subject.consumerGroup?.ref ?? subject.consumer?.ref ?? subject.token?.id ?? '',
    subjectName:
      subject.consumerGroup?.name ?? subject.consumer?.name ?? subject.token?.name ?? null
  };
};
