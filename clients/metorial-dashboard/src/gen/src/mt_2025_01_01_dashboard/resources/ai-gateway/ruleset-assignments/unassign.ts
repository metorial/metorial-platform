import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AiGatewayRulesetAssignmentsUnassignOutput = {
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

export let mapAiGatewayRulesetAssignmentsUnassignOutput =
  /* @__PURE__ */ createMapper<AiGatewayRulesetAssignmentsUnassignOutput>(
    [7, [1, ['created_at']]],
    1
  );

export type AiGatewayRulesetAssignmentsUnassignBody = {
  subjects: { kind: 'consumer_group' | 'consumer' | 'token'; id: string }[];
};

export let mapAiGatewayRulesetAssignmentsUnassignBody =
  /* @__PURE__ */ createMapper<AiGatewayRulesetAssignmentsUnassignBody>(0);
