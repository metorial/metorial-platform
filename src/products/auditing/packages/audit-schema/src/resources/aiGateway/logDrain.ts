import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayLogDrainAuditResource = resource({
  name: 'ai_gateway_log_drain',
  payload: v.typedAny<{
    id: string;
    name: string;
    provider: string;
    config: Record<string, unknown>;
    secretHint: string | null;
    filter: Record<string, unknown>;
    includeContent: boolean;
    status: string;
  }>('ai_gateway_log_drain'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    rotate_secret: true,
    delete: true
  }
});
