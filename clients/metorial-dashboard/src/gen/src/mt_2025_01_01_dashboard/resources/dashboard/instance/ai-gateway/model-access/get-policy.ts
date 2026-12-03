import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayModelAccessGetPolicyOutput = {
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

export let mapDashboardInstanceAiGatewayModelAccessGetPolicyOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayModelAccessGetPolicyOutput>(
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

export type DashboardInstanceAiGatewayModelAccessGetPolicyQuery = {
  scope: 'instance' | 'token' | 'consumer';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
};

export let mapDashboardInstanceAiGatewayModelAccessGetPolicyQuery =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayModelAccessGetPolicyQuery>(
    ['token_id', 'consumer_id']
  );
