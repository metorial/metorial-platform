import type {
  Consumer,
  GatewayToken,
  Instance,
  Organization,
  Project
} from '@mtsrc/ai-gateway-db';
import { resolveGuardrailPolicy } from '@mtsrc/ai-gateway-module-guardrails';
import { resolveInstanceSettings, type GatewayPrincipal } from '@mtsrc/ai-gateway-spec';

export type GatewayTokenForPrincipal = GatewayToken & {
  organization: Organization;
  instance: Instance & { project: Project };
  consumer: Consumer | null;
};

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
    allowedModels: gatewayToken.allowedModels,
    limits: gatewayToken.limits,
    metadata: gatewayToken.metadata,
    playground:
      gatewayToken.kind == 'playground'
        ? { ...gatewayToken.playground, actorRef: gatewayToken.createdByRef }
        : null
  },
  consumer: gatewayToken.consumer
    ? { ref: gatewayToken.consumer.ref, limits: gatewayToken.consumer.limits }
    : null,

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
    settings: resolveInstanceSettings(gatewayToken.instance.settings),
    limits: gatewayToken.instance.limits
  },

  guardrails: resolveGuardrailPolicy({
    token: gatewayToken.guardrails,
    instance: gatewayToken.instance.settings.guardrails ?? null
  })
});
