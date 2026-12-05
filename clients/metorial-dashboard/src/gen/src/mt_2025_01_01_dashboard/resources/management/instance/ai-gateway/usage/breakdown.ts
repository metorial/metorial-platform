import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayUsageBreakdownOutput = {
  object: 'ai_gateway.usage_breakdown';
  from: Date;
  to: Date;
  groupBy:
    | 'model'
    | 'provider'
    | 'provider_connection'
    | 'token'
    | 'consumer'
    | 'virtual_model'
    | 'rule'
    | 'status'
    | 'error_code'
    | 'source'
    | null;
  rows: {
    key: string | null;
    label: string | null;
    requests: number;
    succeeded: number;
    failed: number;
    rejected: number;
    cancelled: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    metorialCostUsd: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    customerCostUsd: number;
    decisionCostUsd: number;
    cacheHits: number;
    savedUsd: number;
    servedInputTokens: number;
    servedOutputTokens: number;
    guardrailBlocked: number;
    guardrailFlagged: number;
    latencyMs: { p50: number | null; p95: number | null; avg: number | null };
    timeToFirstTokenMs: { p50: number | null; avg: number | null };
  }[];
  other: {
    requests: number;
    succeeded: number;
    failed: number;
    rejected: number;
    cancelled: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    metorialCostUsd: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    customerCostUsd: number;
    decisionCostUsd: number;
    cacheHits: number;
    savedUsd: number;
    servedInputTokens: number;
    servedOutputTokens: number;
    guardrailBlocked: number;
    guardrailFlagged: number;
    latencyMs: { p50: number | null; p95: number | null; avg: number | null };
    timeToFirstTokenMs: { p50: number | null; avg: number | null };
  } | null;
  total: {
    requests: number;
    succeeded: number;
    failed: number;
    rejected: number;
    cancelled: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    metorialCostUsd: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    customerCostUsd: number;
    decisionCostUsd: number;
    cacheHits: number;
    savedUsd: number;
    servedInputTokens: number;
    servedOutputTokens: number;
    guardrailBlocked: number;
    guardrailFlagged: number;
    latencyMs: { p50: number | null; p95: number | null; avg: number | null };
    timeToFirstTokenMs: { p50: number | null; avg: number | null };
  };
  previousTotal: {
    requests: number;
    succeeded: number;
    failed: number;
    rejected: number;
    cancelled: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    metorialCostUsd: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    reasoningTokens: number;
    customerCostUsd: number;
    decisionCostUsd: number;
    cacheHits: number;
    savedUsd: number;
    servedInputTokens: number;
    servedOutputTokens: number;
    guardrailBlocked: number;
    guardrailFlagged: number;
    latencyMs: { p50: number | null; p95: number | null; avg: number | null };
    timeToFirstTokenMs: { p50: number | null; avg: number | null };
  } | null;
};

export let mapManagementInstanceAiGatewayUsageBreakdownOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayUsageBreakdownOutput>([
    ['from', 0, 4],
    ['to', 0, 4],
    'group_by',
    [
      'rows',
      0,
      [
        2,
        [
          1,
          [
            'input_tokens',
            'output_tokens',
            'cost_usd',
            'metorial_cost_usd',
            'cache_read_tokens',
            'cache_write_tokens',
            'reasoning_tokens',
            'customer_cost_usd',
            'decision_cost_usd',
            'cache_hits',
            'saved_usd',
            'served_input_tokens',
            'served_output_tokens',
            'guardrail_blocked',
            'guardrail_flagged',
            'latency_ms',
            'time_to_first_token_ms'
          ]
        ]
      ]
    ],
    [
      'other',
      0,
      [
        1,
        [
          'input_tokens',
          'output_tokens',
          'cost_usd',
          'metorial_cost_usd',
          'cache_read_tokens',
          'cache_write_tokens',
          'reasoning_tokens',
          'customer_cost_usd',
          'decision_cost_usd',
          'cache_hits',
          'saved_usd',
          'served_input_tokens',
          'served_output_tokens',
          'guardrail_blocked',
          'guardrail_flagged',
          'latency_ms',
          'time_to_first_token_ms'
        ]
      ]
    ],
    [
      'total',
      0,
      [
        1,
        [
          'input_tokens',
          'output_tokens',
          'cost_usd',
          'metorial_cost_usd',
          'cache_read_tokens',
          'cache_write_tokens',
          'reasoning_tokens',
          'customer_cost_usd',
          'decision_cost_usd',
          'cache_hits',
          'saved_usd',
          'served_input_tokens',
          'served_output_tokens',
          'guardrail_blocked',
          'guardrail_flagged',
          'latency_ms',
          'time_to_first_token_ms'
        ]
      ]
    ],
    [
      'previous_total',
      1,
      [
        1,
        [
          'input_tokens',
          'output_tokens',
          'cost_usd',
          'metorial_cost_usd',
          'cache_read_tokens',
          'cache_write_tokens',
          'reasoning_tokens',
          'customer_cost_usd',
          'decision_cost_usd',
          'cache_hits',
          'saved_usd',
          'served_input_tokens',
          'served_output_tokens',
          'guardrail_blocked',
          'guardrail_flagged',
          'latency_ms',
          'time_to_first_token_ms'
        ]
      ]
    ]
  ]);

export type ManagementInstanceAiGatewayUsageBreakdownQuery = {
  from: Date;
  to: Date;
  tokenId?: string | string[] | undefined;
  consumerId?: string | string[] | undefined;
  model?: string | string[] | undefined;
  virtualModelId?: string | string[] | undefined;
  ruleId?: string | string[] | undefined;
  provider?: string | string[] | undefined;
  providerConnectionId?: string | string[] | undefined;
  status?:
    | 'succeeded'
    | 'failed'
    | 'cancelled'
    | 'rejected'
    | ('succeeded' | 'failed' | 'cancelled' | 'rejected')[]
    | undefined;
  source?: 'api' | 'playground' | ('api' | 'playground')[] | undefined;
  cacheHit?: boolean | undefined;
  guardrailCheck?: string | undefined;
  guardrailAction?: 'block' | 'redact' | 'flag' | undefined;
  groupBy?:
    | 'model'
    | 'provider'
    | 'provider_connection'
    | 'token'
    | 'consumer'
    | 'virtual_model'
    | 'rule'
    | 'status'
    | 'error_code'
    | 'source'
    | undefined;
  orderBy?: 'requests' | 'cost' | 'tokens' | undefined;
  limit?: number | undefined;
  compareToPrevious?: boolean | undefined;
};

export let mapManagementInstanceAiGatewayUsageBreakdownQuery =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayUsageBreakdownQuery>([
    ['from', 0, 4],
    ['to', 0, 4],
    'token_id',
    'consumer_id',
    'virtual_model_id',
    'rule_id',
    'provider_connection_id',
    'cache_hit',
    'guardrail_check',
    'guardrail_action',
    'group_by',
    'order_by',
    'compare_to_previous'
  ]);
