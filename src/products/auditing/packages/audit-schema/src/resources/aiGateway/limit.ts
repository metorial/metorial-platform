import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayLimitAuditResource = resource({
  name: 'ai_gateway_limit',
  payload: v.typedAny<{
    id: string;
    name: string | null;
    scope: 'instance' | 'token' | 'consumer' | 'ruleset';
    rulesetId: string | null;
    rulesetName: string | null;
    tokenId: string | null;
    consumerId: string | null;
    metric: string;
    amount: number;
    interval: string;
    mode: string;
    pool: string;
    enforced: boolean;
  }>('ai_gateway_limit'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    delete: true
  }
});
