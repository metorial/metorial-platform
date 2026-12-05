import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayModelAccessPolicyAuditResource = resource({
  name: 'ai_gateway_model_access_policy',
  payload: v.typedAny<{
    id: string | null;
    scope: 'instance' | 'token' | 'consumer' | 'ruleset';
    rulesetId: string | null;
    rulesetName: string | null;
    tokenId: string | null;
    consumerId: string | null;
    modelDefault: string | null;
    providerDefault: string | null;
  }>('ai_gateway_model_access_policy'),
  presenter: undefined,
  actions: {
    update: true
  }
});
