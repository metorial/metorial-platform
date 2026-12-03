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
    enforced: boolean;
    steps: {
      policyId: string;
      rulesetId: string;
      tier: 'token' | 'consumer' | 'group' | 'global';
      allowed: boolean | null;
      rule: {
        id: string;
        target: {
          kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
          slug: string;
        };
        effect: 'allow' | 'block';
        enforced: boolean;
      } | null;
      default: 'allow' | 'block' | null;
    }[];
    decidedBy: {
      policyId: string;
      rulesetId: string;
      tier: 'token' | 'consumer' | 'group' | 'global';
      allowed: boolean | null;
      rule: {
        id: string;
        target: {
          kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
          slug: string;
        };
        effect: 'allow' | 'block';
        enforced: boolean;
      } | null;
      default: 'allow' | 'block' | null;
    } | null;
    blockedBy: {
      policyId: string;
      rulesetId: string;
      tier: 'token' | 'consumer' | 'group' | 'global';
      allowed: boolean | null;
      rule: {
        id: string;
        target: {
          kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
          slug: string;
        };
        effect: 'allow' | 'block';
        enforced: boolean;
      } | null;
      default: 'allow' | 'block' | null;
    } | null;
  };
  providers: {
    slug: string;
    name: string;
    allowed: boolean;
    enforced: boolean;
    steps: {
      policyId: string;
      rulesetId: string;
      tier: 'token' | 'consumer' | 'group' | 'global';
      allowed: boolean | null;
      rule: {
        id: string;
        target: {
          kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
          slug: string;
        };
        effect: 'allow' | 'block';
        enforced: boolean;
      } | null;
      default: 'allow' | 'block' | null;
    }[];
    decidedBy: {
      policyId: string;
      rulesetId: string;
      tier: 'token' | 'consumer' | 'group' | 'global';
      allowed: boolean | null;
      rule: {
        id: string;
        target: {
          kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
          slug: string;
        };
        effect: 'allow' | 'block';
        enforced: boolean;
      } | null;
      default: 'allow' | 'block' | null;
    } | null;
    blockedBy: {
      policyId: string;
      rulesetId: string;
      tier: 'token' | 'consumer' | 'group' | 'global';
      allowed: boolean | null;
      rule: {
        id: string;
        target: {
          kind: 'lab' | 'family' | 'model' | 'provider' | 'virtual_model';
          slug: string;
        };
        effect: 'allow' | 'block';
        enforced: boolean;
      } | null;
      default: 'allow' | 'block' | null;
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
            ['steps', 0, [2, [1, ['policy_id', 'ruleset_id']]]],
            ['decided_by', 1, [1, ['policy_id', 'ruleset_id']]],
            ['blocked_by', 1, [1, ['policy_id', 'ruleset_id']]]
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
              ['steps', 0, [2, [1, ['policy_id', 'ruleset_id']]]],
              ['decided_by', 1, [1, ['policy_id', 'ruleset_id']]],
              ['blocked_by', 1, [1, ['policy_id', 'ruleset_id']]]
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
