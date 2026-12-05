import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayRulesetAssignmentsUnassignOutput = {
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

export let mapManagementInstanceAiGatewayRulesetAssignmentsUnassignOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayRulesetAssignmentsUnassignOutput>(
    [7, [1, ['created_at']]],
    1
  );

export type ManagementInstanceAiGatewayRulesetAssignmentsUnassignBody = {
  subjects: { kind: 'consumer_group' | 'consumer' | 'token'; id: string }[];
};

export let mapManagementInstanceAiGatewayRulesetAssignmentsUnassignBody =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayRulesetAssignmentsUnassignBody>(
    0
  );
