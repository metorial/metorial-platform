import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayModelAccessRuleAuditResource = resource({
  name: 'ai_gateway_model_access_rule',
  payload: v.typedAny<{
    id: string;
    scope: 'instance' | 'token' | 'consumer' | 'ruleset';
    rulesetId: string | null;
    rulesetName: string | null;
    tokenId: string | null;
    consumerId: string | null;
    targetKind: string;
    targetSlug: string;
    effect: string;
    enforced: boolean;
    note: string | null;
  }>('ai_gateway_model_access_rule'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    delete: true
  }
});
