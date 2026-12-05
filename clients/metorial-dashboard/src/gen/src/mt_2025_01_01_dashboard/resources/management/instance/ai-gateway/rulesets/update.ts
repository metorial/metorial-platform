import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayRulesetsUpdateOutput = {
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
              'email' | 'phone' | 'credit_card' | 'iban' | 'ssn' | 'ip_address'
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
};

export let mapManagementInstanceAiGatewayRulesetsUpdateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayRulesetsUpdateOutput>(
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
    ],
    1
  );

export type ManagementInstanceAiGatewayRulesetsUpdateBody = {
  name?: string | undefined;
  description?: string | null | undefined;
  config?:
    | {
        guardrails?:
          | {
              pii?:
                | {
                    enabled: boolean;
                    input?: 'block' | 'redact' | 'flag' | undefined;
                    output?: 'flag' | undefined;
                    types?:
                      | (
                          | 'email'
                          | 'phone'
                          | 'credit_card'
                          | 'iban'
                          | 'ssn'
                          | 'ip_address'
                        )[]
                      | undefined;
                    enforced?: boolean | undefined;
                  }
                | null
                | undefined;
              secrets?:
                | {
                    enabled: boolean;
                    input?: 'block' | 'redact' | 'flag' | undefined;
                    output?: 'flag' | undefined;
                    enforced?: boolean | undefined;
                  }
                | null
                | undefined;
              blockedTerms?:
                | {
                    enabled: boolean;
                    input?: 'block' | 'flag' | undefined;
                    output?: 'flag' | undefined;
                    terms?: string[] | undefined;
                    includeInherited?: boolean | undefined;
                    enforced?: boolean | undefined;
                  }
                | null
                | undefined;
            }
          | null
          | undefined;
        responseCache?:
          | {
              enabled: boolean;
              ttlSeconds?: number | undefined;
              scope?: 'token' | 'instance' | undefined;
              enforced?: boolean | undefined;
            }
          | null
          | undefined;
        promptCaching?:
          | {
              mode: 'off' | 'auto';
              affinity?: 'instance' | 'token' | 'off' | undefined;
              enforced?: boolean | undefined;
            }
          | null
          | undefined;
        data?:
          | {
              zdr?:
                | { required: boolean; enforced?: boolean | undefined }
                | undefined;
              contentLogging?:
                | { enabled: boolean; enforced?: boolean | undefined }
                | undefined;
            }
          | null
          | undefined;
      }
    | undefined;
};

export let mapManagementInstanceAiGatewayRulesetsUpdateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayRulesetsUpdateBody>([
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
    ]
  ]);
