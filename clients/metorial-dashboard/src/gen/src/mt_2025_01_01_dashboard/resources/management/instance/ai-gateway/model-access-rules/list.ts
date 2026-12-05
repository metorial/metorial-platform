import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelAccessRulesListOutput = {
  object: 'list';
  items: {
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
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceAiGatewayModelAccessRulesListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayModelAccessRulesListOutput>(
    [7, 8]
  );

export type ManagementInstanceAiGatewayModelAccessRulesListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  scope?: 'instance' | undefined;
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  rulesetId?: string | undefined;
  targetKind?:
    | 'lab'
    | 'family'
    | 'model'
    | 'provider'
    | 'virtual_model'
    | ('lab' | 'family' | 'model' | 'provider' | 'virtual_model')[]
    | undefined;
  effect?: 'allow' | 'block' | ('allow' | 'block')[] | undefined;
  search?: string | undefined;
  id?: string | string[] | undefined;
};

export let mapManagementInstanceAiGatewayModelAccessRulesListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayModelAccessRulesListQuery>(
    [3, [[0, [1, ['token_id', 'consumer_id', 'ruleset_id', 'target_kind']]]]]
  );
