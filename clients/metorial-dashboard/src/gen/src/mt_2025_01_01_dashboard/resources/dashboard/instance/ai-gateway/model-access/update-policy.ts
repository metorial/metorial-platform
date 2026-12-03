import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayModelAccessUpdatePolicyOutput = {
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

export let mapDashboardInstanceAiGatewayModelAccessUpdatePolicyOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayModelAccessUpdatePolicyOutput>(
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

export type DashboardInstanceAiGatewayModelAccessUpdatePolicyBody = {
  scope: 'instance' | 'token' | 'consumer';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  modelDefault?: 'allow' | 'block' | undefined;
  providerDefault?: 'allow' | 'block' | undefined;
};

export let mapDashboardInstanceAiGatewayModelAccessUpdatePolicyBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayModelAccessUpdatePolicyBody>(
    ['token_id', 'consumer_id', 'model_default', 'provider_default']
  );
