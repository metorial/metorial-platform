import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelAccessRulesDeleteManyOutput = {
  object: 'ai_gateway.model_access_rule_deletion';
  deletedCount: number;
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

export let mapManagementInstanceAiGatewayModelAccessRulesDeleteManyOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessRulesDeleteManyOutput>(
    ['deleted_count', ['rules', 0, [2, 8]]]
  );

export type ManagementInstanceAiGatewayModelAccessRulesDeleteManyBody = {
  ruleIds: string[];
};

export let mapManagementInstanceAiGatewayModelAccessRulesDeleteManyBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessRulesDeleteManyBody>(
    ['rule_ids']
  );
