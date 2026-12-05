import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayRulesetAssignmentsSetOutput = {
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

export let mapDashboardInstanceAiGatewayRulesetAssignmentsSetOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayRulesetAssignmentsSetOutput>(
    [7, [1, ['created_at']]],
    1
  );

export type DashboardInstanceAiGatewayRulesetAssignmentsSetBody = {
  subject: { kind: 'consumer_group' | 'consumer' | 'token'; id: string };
  rulesetIds: string[];
};

export let mapDashboardInstanceAiGatewayRulesetAssignmentsSetBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayRulesetAssignmentsSetBody>(
    ['ruleset_ids']
  );
