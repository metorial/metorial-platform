import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput = {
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

export let mapDashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput>(
    [7, [1, ['created_at']]],
    1
  );

export type DashboardInstanceAiGatewayRulesetAssignmentsUnassignBody = {
  subjects: { kind: 'consumer_group' | 'consumer' | 'token'; id: string }[];
};

export let mapDashboardInstanceAiGatewayRulesetAssignmentsUnassignBody =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayRulesetAssignmentsUnassignBody>(
    0
  );
