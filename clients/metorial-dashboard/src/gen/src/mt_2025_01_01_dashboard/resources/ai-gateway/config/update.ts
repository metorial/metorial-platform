import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayConfigUpdateOutput = {
  object: 'ai_gateway.config';
  logRetentionDays: number;
  settings: {
    contentLogging: { retentionDays: number };
    metorialModels: { enabled: boolean };
    fallbacks: { enabled: boolean };
  };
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

export let mapAiGatewayConfigUpdateOutput =
  /* @__PURE__ */ mapObject<AiGatewayConfigUpdateOutput>(
    [
      'log_retention_days',
      [
        'settings',
        0,
        [
          1,
          [['content_logging', 1, [1, ['retention_days']]], 'metorial_models']
        ]
      ],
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

export type AiGatewayConfigUpdateBody = {
  logRetentionDays?: number | undefined;
  settings?:
    | {
        contentLogging?: { retentionDays?: number | undefined } | undefined;
        metorialModels?: { enabled?: boolean | undefined } | undefined;
        fallbacks?: { enabled?: boolean | undefined } | undefined;
      }
    | undefined;
};

export let mapAiGatewayConfigUpdateBody =
  /* @__PURE__ */ mapObject<AiGatewayConfigUpdateBody>([
    'log_retention_days',
    [
      'settings',
      0,
      [1, [['content_logging', 1, [1, ['retention_days']]], 'metorial_models']]
    ]
  ]);
