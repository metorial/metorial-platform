import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayVirtualModelTemplatesListOutput = {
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

export let mapManagementInstanceAiGatewayVirtualModelTemplatesListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayVirtualModelTemplatesListOutput>(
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
