import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelAccessGetPolicyOutput = {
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

export let mapManagementInstanceAiGatewayModelAccessGetPolicyOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessGetPolicyOutput>(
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

export type ManagementInstanceAiGatewayModelAccessGetPolicyQuery = {
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  rulesetId?: string | undefined;
};

export let mapManagementInstanceAiGatewayModelAccessGetPolicyQuery =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessGetPolicyQuery>(
    ['token_id', 'consumer_id', 'ruleset_id']
  );
