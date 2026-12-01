import type {
  AuditAiGatewayConfig,
  AuditAiGatewayConsumerLimits,
  AuditAiGatewayLogDrain,
  AuditAiGatewayProviderConnection,
  AuditAiGatewaySpendAlert,
  AuditAiGatewayToken,
  AuditAiGatewayVirtualModel
} from '@metorial/fabric';
import type {
  AiGatewayConsumerLimits,
  AiGatewayInstance,
  AiGatewayLogDrain,
  AiGatewayProviderConnection,
  AiGatewaySpendAlert,
  AiGatewayToken,
  AiGatewayVirtualModel
} from './client';

export let toAuditConsumerLimits = (
  consumerLimits: AiGatewayConsumerLimits
): AuditAiGatewayConsumerLimits => ({
  consumerId: consumerLimits.consumerRef,
  limits: consumerLimits.limits
});

export let toAuditSpendAlert = (
  spendAlert: AiGatewaySpendAlert
): AuditAiGatewaySpendAlert => ({
  id: spendAlert.id,
  scope: spendAlert.scope,
  limitId: spendAlert.limitId,
  tokenId: spendAlert.token?.id ?? null,
  consumerId: spendAlert.consumerRef,
  thresholds: spendAlert.thresholds,
  notifyAdmins: spendAlert.notifyAdmins,
  memberIds: spendAlert.memberRefs,
  enabled: spendAlert.enabled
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

export let toAuditConfig = (instance: AiGatewayInstance): AuditAiGatewayConfig => ({
  logRetentionDays: instance.logRetentionDays,
  settings: instance.settings,
  limits: instance.limits
});

export let toAuditToken = (token: AiGatewayToken): AuditAiGatewayToken => ({
  id: token.id,
  name: token.name,
  consumerRef: token.consumerRef,
  allowedModels: token.allowedModels,
  guardrails: token.guardrails,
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
