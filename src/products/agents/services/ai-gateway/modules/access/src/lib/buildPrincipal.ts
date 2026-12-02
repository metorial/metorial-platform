import type {
  Consumer,
  GatewayToken,
  Instance,
  Limit,
  Organization,
  Project
} from '@mtsrc/ai-gateway-db';
import { resolveGuardrailPolicy } from '@mtsrc/ai-gateway-module-guardrails';
import {
  resolveInstanceSettings,
  toGatewayLimit,
  type GatewayPrincipal
} from '@mtsrc/ai-gateway-spec';

let limitsInclude = (scope: Limit['scope']) =>
  ({ where: { scope }, orderBy: { oid: 'asc' } }) as const;

export let principalInclude = {
  organization: true,
  limits: limitsInclude('token'),
  instance: { include: { project: true, limits: limitsInclude('instance') } },
  consumer: { include: { limits: limitsInclude('consumer') } }
} as const;

export type GatewayTokenForPrincipal = GatewayToken & {
  organization: Organization;
  limits: Limit[];
  instance: Instance & { project: Project; limits: Limit[] };
  consumer: (Consumer & { limits: Limit[] }) | null;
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
    limits: gatewayToken.limits.map(toGatewayLimit),
    metadata: gatewayToken.metadata,
    playground:
      gatewayToken.kind == 'playground'
        ? { ...gatewayToken.playground, actorRef: gatewayToken.createdByRef }
        : null
  },
  consumer: gatewayToken.consumer
    ? {
        ref: gatewayToken.consumer.ref,
        limits: gatewayToken.consumer.limits.map(toGatewayLimit)
      }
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
    limits: gatewayToken.instance.limits.map(toGatewayLimit)
  },

  guardrails: resolveGuardrailPolicy({
    token: gatewayToken.guardrails,
    instance: gatewayToken.instance.settings.guardrails ?? null
  })
});
