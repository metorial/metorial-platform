import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayCustomRulesGetOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.ruleset';
    id: string;
    kind: 'global' | 'shared' | 'custom';
    name: string | null;
    description: string | null;
    priority: number;
    owner: {
      scope: 'instance' | 'token' | 'consumer' | 'ruleset';
      token: { id: string; name: string } | null;
      consumer: { id: string; name: string } | null;
    };
    config: {
      guardrails: {
        pii: {
          enabled: boolean;
          enforced: boolean;
          input: 'block' | 'redact' | 'flag' | null;
          output: 'flag' | null;
          types:
            | (
                | 'email'
                | 'phone'
                | 'credit_card'
                | 'iban'
                | 'ssn'
                | 'ip_address'
              )[]
            | null;
        } | null;
        secrets: {
          enabled: boolean;
          enforced: boolean;
          input: 'block' | 'redact' | 'flag' | null;
          output: 'flag' | null;
        } | null;
        blockedTerms: {
          enabled: boolean;
          enforced: boolean;
          input: 'block' | 'flag' | null;
          output: 'flag' | null;
          terms: string[];
          includeInherited: boolean;
        } | null;
      } | null;
      responseCache: {
        enabled: boolean;
        ttlSeconds: number | null;
        scope: 'token' | 'instance' | null;
        enforced: boolean;
      } | null;
      promptCaching: {
        mode: 'off' | 'auto';
        affinity: 'instance' | 'token' | 'off' | null;
        enforced: boolean;
      } | null;
      data: {
        zdr: { required: boolean; enforced: boolean } | null;
        contentLogging: { enabled: boolean; enforced: boolean } | null;
      } | null;
    };
    modelAccess: {
      modelDefault: 'allow' | 'block' | null;
      providerDefault: 'allow' | 'block' | null;
      ruleCount: number;
    };
    limitCount: number;
    assignmentCount: number;
    createdAt: Date;
    updatedAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceAiGatewayCustomRulesGetOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayCustomRulesGetOutput>(
    [
      7,
      [
        1,
        [
          [
            'config',
            0,
            [
              1,
              [
                [
                  'guardrails',
                  0,
                  [1, [['blocked_terms', 1, [1, ['include_inherited']]]]]
                ],
                ['response_cache', 1, [1, ['ttl_seconds']]],
                'prompt_caching',
                ['data', 0, [1, ['content_logging']]]
              ]
            ]
          ],
          [
            'model_access',
            1,
            [1, ['model_default', 'provider_default', 'rule_count']]
          ],
          'limit_count',
          'assignment_count',
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );

export type ManagementInstanceAiGatewayCustomRulesGetQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  scope: 'instance' | 'token' | 'consumer';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
};

export let mapManagementInstanceAiGatewayCustomRulesGetQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayCustomRulesGetQuery>([
    3,
    [[0, [1, ['token_id', 'consumer_id']]]]
  ]);
