import type { Consumer, GatewayToken, Instance, Project } from '@mtsrc/ai-gateway-db';
import { getGatewayTokenPreview } from '@mtsrc/ai-gateway-module-access';

export let gatewayTokenPresenter = (
  gatewayToken: GatewayToken & {
    instance: Instance & { project: Project };
    consumer: Consumer | null;
  }
) => ({
  object: 'ai_gateway#gateway_token',

  id: gatewayToken.id,
  prefix: gatewayToken.prefix,
  secretRedacted: getGatewayTokenPreview(gatewayToken),
  name: gatewayToken.name,
  consumerRef: gatewayToken.consumer?.ref ?? null,

  instance: {
    id: gatewayToken.instance.id,
    ref: gatewayToken.instance.ref,
    projectId: gatewayToken.instance.project.id
  },

  allowedModels: gatewayToken.allowedModels,
  metadata: gatewayToken.metadata,
  guardrails: gatewayToken.guardrails,

  lastUsedAt: gatewayToken.lastUsedAt,
  lastUsedUserAgent: gatewayToken.lastUsedUserAgent,
  expiresAt: gatewayToken.expiresAt,
  revokedAt: gatewayToken.revokedAt,
  createdAt: gatewayToken.createdAt
});
