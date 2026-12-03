import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayModelAccessUpdatePolicyOutput = {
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

export let mapAiGatewayModelAccessUpdatePolicyOutput =
  /* @__PURE__ */ mapObject<AiGatewayModelAccessUpdatePolicyOutput>(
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

export type AiGatewayModelAccessUpdatePolicyBody = {
  scope: 'instance' | 'token' | 'consumer';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  modelDefault?: 'allow' | 'block' | undefined;
  providerDefault?: 'allow' | 'block' | undefined;
};

export let mapAiGatewayModelAccessUpdatePolicyBody =
  /* @__PURE__ */ mapObject<AiGatewayModelAccessUpdatePolicyBody>([
    'token_id',
    'consumer_id',
    'model_default',
    'provider_default'
  ]);
