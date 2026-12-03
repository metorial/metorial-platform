import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelAccessUpdatePolicyOutput = {
  object: 'ai_gateway.model_access_policy';
  id: string | null;
  scope: 'instance' | 'token' | 'consumer';
  tokenId: string | null;
  consumerId: string | null;
  modelDefault: 'allow' | 'block';
  providerDefault: 'allow' | 'block';
  ruleCount: number;
  updatedAt: Date | null;
};

export let mapManagementInstanceAiGatewayModelAccessUpdatePolicyOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessUpdatePolicyOutput>(
    [
      'token_id',
      'consumer_id',
      'model_default',
      'provider_default',
      'rule_count',
      'updated_at'
    ],
    1
  );

export type ManagementInstanceAiGatewayModelAccessUpdatePolicyBody = {
  scope: 'instance' | 'token' | 'consumer';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  modelDefault?: 'allow' | 'block' | undefined;
  providerDefault?: 'allow' | 'block' | undefined;
};

export let mapManagementInstanceAiGatewayModelAccessUpdatePolicyBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessUpdatePolicyBody>(
    ['token_id', 'consumer_id', 'model_default', 'provider_default']
  );
