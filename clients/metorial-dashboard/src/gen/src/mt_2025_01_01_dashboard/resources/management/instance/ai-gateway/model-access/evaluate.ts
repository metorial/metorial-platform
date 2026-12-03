import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayModelAccessEvaluateOutput = {
  object: 'ai_gateway.model_access_evaluation';
  model: {
    slug: string;
    name: string;
    familySlug: string | null;
    lab: { slug: string; name: string };
  };
  allowed: boolean;
  modelDecision: {
    allowed: boolean;
    steps: {
      policyId: string;
      scope: 'instance' | 'token' | 'consumer';
      allowed: boolean;
      rule: {
        id: string;
        target: { kind: 'lab' | 'family' | 'model' | 'provider'; slug: string };
        effect: 'allow' | 'block';
      } | null;
      default: 'allow' | 'block';
    }[];
    blockedBy: {
      policyId: string;
      scope: 'instance' | 'token' | 'consumer';
      allowed: boolean;
      rule: {
        id: string;
        target: { kind: 'lab' | 'family' | 'model' | 'provider'; slug: string };
        effect: 'allow' | 'block';
      } | null;
      default: 'allow' | 'block';
    } | null;
  };
  providers: {
    slug: string;
    name: string;
    allowed: boolean;
    steps: {
      policyId: string;
      scope: 'instance' | 'token' | 'consumer';
      allowed: boolean;
      rule: {
        id: string;
        target: { kind: 'lab' | 'family' | 'model' | 'provider'; slug: string };
        effect: 'allow' | 'block';
      } | null;
      default: 'allow' | 'block';
    }[];
    blockedBy: {
      policyId: string;
      scope: 'instance' | 'token' | 'consumer';
      allowed: boolean;
      rule: {
        id: string;
        target: { kind: 'lab' | 'family' | 'model' | 'provider'; slug: string };
        effect: 'allow' | 'block';
      } | null;
      default: 'allow' | 'block';
    } | null;
  }[];
};

export let mapManagementInstanceAiGatewayModelAccessEvaluateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessEvaluateOutput>(
    [
      ['model', 0, [1, ['family_slug']]],
      [
        'model_decision',
        1,
        [
          1,
          [
            ['steps', 0, [2, [1, ['policy_id']]]],
            ['blocked_by', 1, [1, ['policy_id']]]
          ]
        ]
      ],
      [
        'providers',
        0,
        [
          2,
          [
            1,
            [
              ['steps', 0, [2, [1, ['policy_id']]]],
              ['blocked_by', 1, [1, ['policy_id']]]
            ]
          ]
        ]
      ]
    ]
  );

export type ManagementInstanceAiGatewayModelAccessEvaluateQuery = {
  tokenId: string;
  model: string;
};

export let mapManagementInstanceAiGatewayModelAccessEvaluateQuery =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayModelAccessEvaluateQuery>(
    ['token_id']
  );
