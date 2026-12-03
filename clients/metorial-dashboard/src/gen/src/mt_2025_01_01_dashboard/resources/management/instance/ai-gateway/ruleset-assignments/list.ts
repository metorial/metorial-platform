import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayRulesetAssignmentsListOutput = {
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

export let mapManagementInstanceAiGatewayRulesetAssignmentsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayRulesetAssignmentsListOutput>(
    [7, [1, ['created_at']]],
    1
  );

export type ManagementInstanceAiGatewayRulesetAssignmentsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  rulesetId?: string | undefined;
  subjectKind?: 'consumer_group' | 'consumer' | 'token' | undefined;
  subjectId?: string | undefined;
};

export let mapManagementInstanceAiGatewayRulesetAssignmentsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayRulesetAssignmentsListQuery>(
    [3, [[0, [1, ['ruleset_id', 'subject_kind', 'subject_id']]]]]
  );
