import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayModelAccessRulesCreateOutput = {
  object: 'ai_gateway.model_access_rule_batch';
  createdCount: number;
  updatedCount: number;
  rules: {
    object: 'ai_gateway.model_access_rule';
    id: string;
    scope: 'instance' | 'token' | 'consumer' | 'ruleset';
    ruleset: {
      id: string;
      kind: 'global' | 'shared' | 'custom';
      name: string | null;
    };
    token: { id: string; name: string } | null;
    consumer: {
      object: 'consumer#preview';
      id: string;
      name: string;
      email: string;
    } | null;
    target: {
      kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
      slug: string;
    };
    effect: 'allow' | 'block';
    enforced: boolean;
    note: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
};

export let mapDashboardInstanceAiGatewayModelAccessRulesCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayModelAccessRulesCreateOutput>(
    ['created_count', 'updated_count', ['rules', 0, [2, 8]]]
  );

export type DashboardInstanceAiGatewayModelAccessRulesCreateBody = {
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  rulesetId?: string | undefined;
  rules: {
    target: {
      kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
      slug: string;
    };
    effect: 'allow' | 'block';
    enforced?: boolean | undefined;
    note?: string | null | undefined;
  }[];
};

export let mapDashboardInstanceAiGatewayModelAccessRulesCreateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayModelAccessRulesCreateBody>(
    ['token_id', 'consumer_id', 'ruleset_id']
  );
