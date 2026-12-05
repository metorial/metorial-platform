import { v } from '@lowerdeck/validation';
import type { AiGatewayUsageFilter } from '@metorial/module-ai-gateway';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';

let values = (description: string, examples?: string[]) =>
  v.optional(v.union([v.string(), v.array(v.string(), { modifiers: [v.maxLength(50)] })]), {
    description: `${description}. Repeat the parameter to match any of several values.`,
    examples
  });

let enumValues = <T extends string>(options: readonly [T, ...T[]], description: string) =>
  v.optional(v.union([v.enumOf(options), v.array(v.enumOf(options))]), {
    description: `${description}. Repeat the parameter to match any of several values.`
  });

export let usageFilterQueryFields = {
  token_id: values('Only requests made with these AI gateway tokens'),
  consumer_id: values('Only requests made with tokens of these consumers'),
  model: values('Only requests served by these models, by slug', [
    'anthropic/claude-sonnet-5.5'
  ]),
  virtual_model_id: values('Only requests routed by these virtual models'),
  rule_id: values(
    'Only requests routed by these virtual model rules, as `<virtual_model_id>:<rule_id>` since rule ids are only unique within a virtual model'
  ),
  provider: values(
    'Only requests served by these providers, by slug. `metorial` matches requests served by the Metorial provider.'
  ),
  provider_connection_id: values(
    'Only requests served through these provider connections. `metorial` matches requests served by the Metorial provider.'
  ),
  status: enumValues(
    ['succeeded', 'failed', 'cancelled', 'rejected'],
    'Only requests that ended this way'
  ),
  source: enumValues(
    ['api', 'playground'],
    'Only requests from these sources: `api` for AI gateway tokens, `playground` for the dashboard playground'
  ),
  cache_hit: v.optional(
    v.boolean({
      description:
        'true for only requests served from the response cache, false for only requests that were not'
    })
  ),
  guardrail_check: v.optional(
    v.string({
      description: 'Only requests where this guardrail check matched, e.g. `pii`',
      modifiers: [v.maxLength(100)]
    })
  ),
  guardrail_action: v.optional(
    v.enumOf(['block', 'redact', 'flag'], {
      description: 'Only requests where a guardrail matched and took this action'
    })
  )
};

export let usageRangeQueryFields = {
  from: v.date({ description: 'Start of the range, inclusive' }),
  to: v.date({
    description:
      'End of the range, exclusive. Must be after from. Ranges reach back no further than log retention and at most 400 days.'
  })
};

type UsageFilterQuery = {
  token_id?: string | string[];
  consumer_id?: string | string[];
  model?: string | string[];
  virtual_model_id?: string | string[];
  rule_id?: string | string[];
  provider?: string | string[];
  provider_connection_id?: string | string[];
  status?: AiGatewayUsageFilter['statuses'] extends (infer S)[] | undefined ? S | S[] : never;
  source?: AiGatewayUsageFilter['sources'] extends (infer S)[] | undefined ? S | S[] : never;
  cache_hit?: boolean;
  guardrail_check?: string;
  guardrail_action?: 'block' | 'redact' | 'flag';
};

export let toAiGatewayUsageFilter = (
  query: UsageFilterQuery
): Omit<AiGatewayUsageFilter, 'from' | 'to'> => ({
  tokenIds: normalizeArrayParam(query.token_id),
  consumerIds: normalizeArrayParam(query.consumer_id),
  modelSlugs: normalizeArrayParam(query.model),
  virtualModelIds: normalizeArrayParam(query.virtual_model_id),
  ruleIds: normalizeArrayParam(query.rule_id),
  providerSlugs: normalizeArrayParam(query.provider),
  connectionIds: normalizeArrayParam(query.provider_connection_id),
  statuses: normalizeArrayParam(query.status),
  sources: normalizeArrayParam(query.source),
  cacheHit: query.cache_hit,
  guardrail:
    query.guardrail_check || query.guardrail_action
      ? { check: query.guardrail_check, action: query.guardrail_action }
      : undefined
});
