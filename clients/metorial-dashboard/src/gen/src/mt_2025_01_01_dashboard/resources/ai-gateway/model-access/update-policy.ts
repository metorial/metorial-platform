import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayModelAccessUpdatePolicyOutput = {
  object: 'ai_gateway.model_access_policy';
  id: string | null;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  rulesetId: string | null;
  tokenId: string | null;
  consumerId: string | null;
  modelDefault: 'allow' | 'block' | null;
  providerDefault: 'allow' | 'block' | null;
  ruleCount: number;
  updatedAt: Date | null;
};

export let mapAiGatewayModelAccessUpdatePolicyOutput =
  /* @__PURE__ */ mapObject<AiGatewayModelAccessUpdatePolicyOutput>(
    [
      'ruleset_id',
      'token_id',
      'consumer_id',
      'model_default',
      'provider_default',
      'rule_count',
      'updated_at'
    ],
    1
  );

export type AiGatewayModelAccessUpdatePolicyBody = {
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  rulesetId?: string | undefined;
  modelDefault?: 'allow' | 'block' | null | undefined;
  providerDefault?: 'allow' | 'block' | null | undefined;
};

export let mapAiGatewayModelAccessUpdatePolicyBody =
  /* @__PURE__ */ mapObject<AiGatewayModelAccessUpdatePolicyBody>([
    'token_id',
    'consumer_id',
    'ruleset_id',
    'model_default',
    'provider_default'
  ]);
