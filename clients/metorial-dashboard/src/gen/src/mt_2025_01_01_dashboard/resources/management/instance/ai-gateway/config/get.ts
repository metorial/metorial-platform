import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayConfigGetOutput = {
  object: 'ai_gateway.config';
  logRetentionDays: number;
  settings: {
    contentLogging: { enabled: boolean; retentionDays: number };
    metorialModels: { enabled: boolean };
    fallbacks: { enabled: boolean };
    zeroDataRetention: { required: boolean };
    caching: {
      enabled: boolean;
      ttlSeconds: number;
      scope: 'token' | 'instance';
    };
    promptCaching: {
      mode: 'off' | 'auto';
      affinity: 'instance' | 'token' | 'off';
    };
    guardrails: {
      pii: {
        input: 'block' | 'redact' | 'flag';
        output: 'flag' | null;
        types:
          | (
              'email' | 'phone' | 'credit_card' | 'iban' | 'ssn' | 'ip_address'
            )[]
          | null;
      } | null;
      secrets: {
        input: 'block' | 'redact' | 'flag';
        output: 'flag' | null;
      } | null;
      blockedTerms: {
        input: 'block' | 'flag';
        output: 'flag' | null;
        terms: string[];
      } | null;
    } | null;
  };
  limits: {
    id: string;
    metric: 'requests' | 'tokens' | 'spend_usd';
    amount: number;
    interval: '1m' | '1h' | '1d' | '1mo';
    mode: 'enforce' | 'monitor';
    used: number | null;
    windowStart: Date | null;
    resetsAt: Date | null;
  }[];
  planLimits: {
    metric: 'requests' | 'tokens' | 'metorial_spend_usd';
    amount: number;
    intervalSeconds: number;
    used: number | null;
    windowStart: Date | null;
    resetsAt: Date | null;
  }[];
  disabled: { reason: string | null; since: Date } | null;
  billingRestriction: { reason: string | null; since: Date } | null;
  inferenceUrl: string | null;
  updatedAt: Date;
};

export let mapManagementInstanceAiGatewayConfigGetOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayConfigGetOutput>(
    [
      'log_retention_days',
      [
        'settings',
        0,
        [
          1,
          [
            ['content_logging', 1, [1, ['retention_days']]],
            'metorial_models',
            'zero_data_retention',
            ['caching', 0, [1, ['ttl_seconds']]],
            'prompt_caching',
            ['guardrails', 0, [1, ['blocked_terms']]]
          ]
        ]
      ],
      ['limits', 0, [2, [1, [['window_start', 1, 4], 'resets_at']]]],
      [
        'plan_limits',
        1,
        [2, [1, ['interval_seconds', ['window_start', 1, 4], 'resets_at']]]
      ],
      ['disabled', 0, [1, [['since', 0, 4]]]],
      ['billing_restriction', 1, [1, [['since', 0, 4]]]],
      'inference_url',
      'updated_at'
    ],
    1
  );
