import { v } from '@lowerdeck/validation';
import type {
  AiGatewayUsageBreakdown,
  AiGatewayUsageTimeline
} from '@metorial/module-ai-gateway';
import { Presenter } from '@metorial/presenter';
import { aiGatewayUsageBreakdownType, aiGatewayUsageTimelineType } from '../../types';

type UsageRow = AiGatewayUsageBreakdown['total'];

type UsageRowLite = AiGatewayUsageTimeline['buckets'][number]['total'];

let count = (description: string) => v.number({ description });

let usd = (description: string) => v.number({ description: `${description}, in USD` });

let msOrNull = (description: string) =>
  v.nullable(v.number({ description: `${description}, in ms. Null without requests.` }));

let groupByValues = [
  'model',
  'provider',
  'provider_connection',
  'token',
  'consumer',
  'virtual_model',
  'rule',
  'status',
  'error_code',
  'source'
] as const;

let presentUsageRowLite = (row: UsageRowLite) => ({
  requests: row.requests,
  succeeded: row.succeeded,
  failed: row.failed,
  rejected: row.rejected,
  cancelled: row.cancelled,

  input_tokens: row.inputTokens,
  output_tokens: row.outputTokens,

  cost_usd: row.costUsd,
  metorial_cost_usd: row.metorialCostUsd
});

let presentUsageRow = (row: UsageRow) => ({
  ...presentUsageRowLite(row),

  cache_read_tokens: row.cacheReadTokens,
  cache_write_tokens: row.cacheWriteTokens,
  reasoning_tokens: row.reasoningTokens,

  customer_cost_usd: row.customerCostUsd,
  decision_cost_usd: row.decisionCostUsd,

  cache_hits: row.cacheHits,
  saved_usd: row.savedUsd,
  served_input_tokens: row.servedInputTokens,
  served_output_tokens: row.servedOutputTokens,
  guardrail_blocked: row.guardrailBlocked,
  guardrail_flagged: row.guardrailFlagged,

  latency_ms: {
    p50: row.latencyMs.p50,
    p95: row.latencyMs.p95,
    avg: row.latencyMs.avg
  },
  time_to_first_token_ms: {
    p50: row.ttftMs.p50,
    avg: row.ttftMs.avg
  }
});

let usageRowLiteFields = {
  requests: count('All requests'),
  succeeded: count('Requests that succeeded'),
  failed: count('Requests that were refused or broken off by the provider'),
  rejected: count(
    'Requests rejected before reaching a provider, e.g. by limits, guardrails or invalid parameters'
  ),
  cancelled: count('Requests the client cancelled'),

  input_tokens: count('All input tokens'),
  output_tokens: count('All output tokens'),

  cost_usd: usd('What the requests cost, including virtual model routing decisions'),
  metorial_cost_usd: usd(
    'The part of cost_usd Metorial bills: requests served by the Metorial provider and decisions that ran on it'
  )
};

let usageRowFields = {
  ...usageRowLiteFields,

  cache_read_tokens: count('Input tokens read from the prompt cache'),
  cache_write_tokens: count('Input tokens written to the prompt cache'),
  reasoning_tokens: count('Output tokens used for reasoning'),

  customer_cost_usd: usd('The part of cost_usd billed on your own provider connections'),
  decision_cost_usd: usd('The part of cost_usd spent on virtual model routing decisions'),

  cache_hits: count('Requests served from the response cache'),
  saved_usd: usd('What requests served from the response cache would have cost'),
  served_input_tokens: count(
    'Input tokens of responses served from the response cache. No provider processed them, so input_tokens leaves them out'
  ),
  served_output_tokens: count(
    'Output tokens of responses served from the response cache. No provider generated them, so output_tokens leaves them out'
  ),
  guardrail_blocked: count('Requests a guardrail rejected'),
  guardrail_flagged: count('Requests where a guardrail matched without rejecting them'),

  latency_ms: v.object(
    {
      p50: msOrNull('The median request duration'),
      p95: msOrNull('The 95th percentile request duration'),
      avg: msOrNull('The average request duration')
    },
    {
      description:
        'How long requests took. Percentiles are estimated from duration buckets and can be off by up to 10%.'
    }
  ),
  time_to_first_token_ms: v.object(
    {
      p50: msOrNull('The median time until the first token'),
      avg: msOrNull('The average time until the first token')
    },
    { description: 'How long streamed requests took to produce their first token' }
  )
};

export let v1AiGatewayUsageBreakdownPresenter = Presenter.create(aiGatewayUsageBreakdownType)
  .presenter(async ({ breakdown }) => ({
    object: 'ai_gateway.usage_breakdown' as const,

    from: breakdown.from,
    to: breakdown.to,
    group_by: breakdown.groupBy,

    rows: breakdown.rows.map(row => ({
      key: row.key,
      label: row.label,
      ...presentUsageRow(row)
    })),
    other: breakdown.other ? presentUsageRow(breakdown.other) : null,
    total: presentUsageRow(breakdown.total),
    previous_total: breakdown.previousTotal ? presentUsageRow(breakdown.previousTotal) : null
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.usage_breakdown', {
        description: "String representing the object's type"
      }),

      from: v.date({ description: 'The start of the range, inclusive' }),
      to: v.date({
        description: 'The end of the range, exclusive. Moved back to now when it was later.'
      }),
      group_by: v.nullable(
        v.enumOf(groupByValues, {
          description: 'The dimension rows are grouped by. Null when usage is not grouped.'
        })
      ),

      rows: v.array(
        v.object({
          key: v.nullable(
            v.string({
              description:
                'The value of the group_by dimension, e.g. a model slug or token ID. `metorial` stands for the Metorial provider in provider_connection groups, and `playground` for playground sessions in token groups. Null for requests without a value, e.g. direct requests grouped by virtual_model.'
            })
          ),
          label: v.nullable(
            v.string({
              description:
                'A display name for the key, such as the model, token or consumer name. Null when the key has no name or the resource no longer exists.'
            })
          ),
          ...usageRowFields
        }),
        {
          description:
            'The largest groups, ordered by order_by. Empty when usage is not grouped.'
        }
      ),
      other: v.nullable(
        v.object(usageRowFields, {
          description: 'Every group past the limit, summed. Null when all groups fit in rows.'
        })
      ),
      total: v.object(usageRowFields, { description: 'All requests in the range' }),
      previous_total: v.nullable(
        v.object(usageRowFields, {
          description:
            'All requests in the same-length range right before from. Only set with compare_to_previous.'
        })
      )
    })
  )
  .build();

export let v1AiGatewayUsageTimelinePresenter = Presenter.create(aiGatewayUsageTimelineType)
  .presenter(async ({ usage }) => ({
    object: 'ai_gateway.usage_timeline' as const,

    interval: usage.interval,
    from: usage.from,
    to: usage.to,
    group_by: usage.groupBy,

    keys: usage.keys.map(entry => ({ key: entry.key, label: entry.label })),
    buckets: usage.buckets.map(bucket => ({
      start: bucket.start,
      total: presentUsageRowLite(bucket.total),
      series: Object.fromEntries(
        Object.entries(bucket.series).map(([key, row]) => [key, presentUsageRowLite(row)])
      ),
      latency_ms: { avg: bucket.latencyMs.avg, p50: bucket.latencyMs.p50 },
      time_to_first_token_ms: { avg: bucket.ttftMs.avg }
    }))
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.usage_timeline', {
        description: "String representing the object's type"
      }),

      interval: v.enumOf(['5m', '15m', '1h', '6h', '1d'], {
        description: 'The width of every bucket'
      }),
      from: v.date({
        description: 'The start of the first bucket. Rounded down to a whole interval.'
      }),
      to: v.date({ description: 'The end of the range, exclusive' }),
      group_by: v.nullable(
        v.enumOf(
          groupByValues.filter(groupBy => groupBy != 'status' && groupBy != 'error_code'),
          { description: 'The dimension series are split by. Null without grouping.' }
        )
      ),

      keys: v.array(
        v.object({
          key: v.string({
            description:
              'A series key: a value of the group_by dimension, `none` for requests without a value, or `other` for everything outside the largest groups'
          }),
          label: v.nullable(
            v.string({ description: 'A display name for the key. Null when it has none.' })
          )
        }),
        {
          description:
            'The series in every bucket, largest first: the 8 largest groups over the whole range by cost, then `other`. Empty without grouping.'
        }
      ),
      buckets: v.array(
        v.object({
          start: v.date({ description: 'When the bucket starts' }),
          total: v.object(usageRowLiteFields, { description: 'All requests in the bucket' }),
          series: v.record(v.object(usageRowLiteFields), {
            description:
              'Requests in the bucket per series key. Keys without requests in the bucket are left out.'
          }),
          latency_ms: v.object(
            {
              avg: msOrNull('The average request duration'),
              p50: msOrNull('The median request duration')
            },
            {
              description:
                'How long the requests in the bucket took, across all series. The median is estimated from duration buckets and can be off by up to 10%.'
            }
          ),
          time_to_first_token_ms: v.object(
            {
              avg: msOrNull('The average time until the first token')
            },
            {
              description:
                'How long the streamed requests in the bucket took to produce their first token, across all series.'
            }
          )
        }),
        {
          description:
            'Usage per interval, oldest first. Intervals without requests are included with zeros.'
        }
      )
    })
  )
  .build();
