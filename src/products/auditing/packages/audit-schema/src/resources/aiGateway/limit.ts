import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayLimitAuditResource = resource({
  name: 'ai_gateway_limit',
  payload: v.typedAny<{
    id: string;
    name: string | null;
    scope: 'instance' | 'token' | 'consumer';
    tokenId: string | null;
    consumerId: string | null;
    metric: string;
    amount: number;
    interval: string;
    mode: string;
  }>('ai_gateway_limit'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    delete: true
  }
});
