import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayVirtualModelTemplatesListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.virtual_model.template';
    slug: string;
    name: string;
    description: string;
    parameters: {
      key: string;
      name: string;
      description: string;
      suggestedModel: string;
      available: boolean;
    }[];
    usesDecisionModel: boolean;
    decisionModel: { model: string; available: boolean } | null;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceAiGatewayVirtualModelTemplatesListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayVirtualModelTemplatesListOutput>(
    [
      7,
      [
        1,
        [
          ['parameters', 0, [2, [1, ['suggested_model']]]],
          'uses_decision_model',
          'decision_model'
        ]
      ]
    ]
  );
