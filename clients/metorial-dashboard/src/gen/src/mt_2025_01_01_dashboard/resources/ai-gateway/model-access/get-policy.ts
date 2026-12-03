import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayModelAccessGetPolicyOutput = {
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

export let mapAiGatewayModelAccessGetPolicyOutput =
  /* @__PURE__ */ mapObject<AiGatewayModelAccessGetPolicyOutput>(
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

export type AiGatewayModelAccessGetPolicyQuery = {
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  rulesetId?: string | undefined;
};

export let mapAiGatewayModelAccessGetPolicyQuery =
  /* @__PURE__ */ mapObject<AiGatewayModelAccessGetPolicyQuery>([
    'token_id',
    'consumer_id',
    'ruleset_id'
  ]);
