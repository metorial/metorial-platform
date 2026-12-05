import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayRulesetAssignmentsSetOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.ruleset_assignment';
    id: string;
    ruleset: {
      id: string;
      kind: 'global' | 'shared' | 'custom';
      name: string | null;
      priority: number;
    };
    subject: {
      kind: 'consumer_group' | 'consumer' | 'token';
      id: string;
      name: string | null;
    };
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceAiGatewayRulesetAssignmentsSetOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayRulesetAssignmentsSetOutput>(
    [7, [1, ['created_at']]],
    1
  );

export type ManagementInstanceAiGatewayRulesetAssignmentsSetBody = {
  subject: { kind: 'consumer_group' | 'consumer' | 'token'; id: string };
  rulesetIds: string[];
};

export let mapManagementInstanceAiGatewayRulesetAssignmentsSetBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayRulesetAssignmentsSetBody>(
    ['ruleset_ids']
  );
