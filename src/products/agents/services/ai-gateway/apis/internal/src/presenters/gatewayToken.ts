import type { Consumer, GatewayToken, Instance, Project } from '@mtsrc/ai-gateway-db';

export let gatewayTokenPresenter = (
  gatewayToken: GatewayToken & {
    instance: Instance & { project: Project };
    consumer: Consumer | null;
  }
) => ({
  object: 'ai_gateway#gateway_token',

  id: gatewayToken.id,
  prefix: gatewayToken.prefix,
  name: gatewayToken.name,
  consumerRef: gatewayToken.consumer?.ref ?? null,

  instance: {
    id: gatewayToken.instance.id,
    ref: gatewayToken.instance.ref,
    projectId: gatewayToken.instance.project.id
  },

  allowedModels: gatewayToken.allowedModels,
  limits: gatewayToken.limits,
  metadata: gatewayToken.metadata,
  guardrails: gatewayToken.guardrails,

  lastUsedAt: gatewayToken.lastUsedAt,
  lastUsedUserAgent: gatewayToken.lastUsedUserAgent,
  expiresAt: gatewayToken.expiresAt,
  revokedAt: gatewayToken.revokedAt,
  createdAt: gatewayToken.createdAt
});
