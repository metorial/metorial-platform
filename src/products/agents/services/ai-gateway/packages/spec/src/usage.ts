import { v, type ValidationTypeValue } from '@lowerdeck/validation';

// `ttl: null` holds written tokens the provider reported without saying which lifetime they got;
// they are priced at the provider's default lifetime.
export type CacheWriteTokens = { ttl: string | null; tokens: number };

// Mirrors the AI SDK LanguageModelV4 usage shape, with missing counts already filled in, so the
// gateway logs and prices one normalized form regardless of which provider reported it.
export type GatewayUsage = {
  input: {
    total: number;
    noCache: number;
    cacheRead: number;
    cacheWrite: {
      total: number;
      byTtl: CacheWriteTokens[];
    };
  };
  output: {
    total: number;
    text: number;
    reasoning: number;
  };
};

export type GatewayCostComponent =
  'input' | 'cacheRead' | 'cacheWrite' | 'output' | 'reasoning';

export type GatewayCost = {
  currency: 'USD';
  priced: boolean;
  components: Record<GatewayCostComponent, number>;
  totalUsd: number;
  unpricedComponents?: GatewayCostComponent[];
};

export let emptyUsage = (): GatewayUsage => ({
  input: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: { total: 0, byTtl: [] } },
  output: { total: 0, text: 0, reasoning: 0 }
});

export let inputOnlyUsage = (inputTokens: number): GatewayUsage => ({
  ...emptyUsage(),
  input: { ...emptyUsage().input, total: inputTokens, noCache: inputTokens }
});

// What a response-cache hit reports to the client: the same token totals, so context-window
// tracking keeps working, with all input served from cache.
export let servedFromCacheUsage = (usage: GatewayUsage): GatewayUsage => ({
  input: {
    total: usage.input.total,
    noCache: 0,
    cacheRead: usage.input.total,
    cacheWrite: { total: 0, byTtl: [] }
  },
  output: { ...usage.output }
});

export let inferenceStatuses = ['succeeded', 'failed', 'cancelled', 'rejected'] as const;

export type InferenceStatus = (typeof inferenceStatuses)[number];

export let inferenceSources = ['api', 'playground'] as const;

export type InferenceSource = (typeof inferenceSources)[number];

export let guardrailActions = ['block', 'redact', 'flag'] as const;

export type GuardrailAction = (typeof guardrailActions)[number];

export let platformConnectionKey = 'metorial';

export let maxUsageRangeDays = 400;

let filterValues = v.optional(v.array(v.string(), { modifiers: [v.maxLength(50)] }));

let usageFilterFields = {
  from: v.date(),
  to: v.date(),
  tokenIds: filterValues,
  consumerRefs: filterValues,
  modelSlugs: filterValues,
  virtualModelIds: filterValues,
  ruleIds: filterValues,
  providerSlugs: filterValues,
  connectionIds: filterValues,
  connectionOwner: v.optional(v.enumOf(['customer', 'platform'])),
  statuses: v.optional(v.array(v.enumOf(inferenceStatuses))),
  sources: v.optional(v.array(v.enumOf(inferenceSources))),
  cacheHit: v.optional(v.boolean()),
  guardrail: v.optional(
    v.object({
      check: v.optional(v.string({ modifiers: [v.maxLength(100)] })),
      action: v.optional(v.enumOf(guardrailActions))
    })
  )
};

export let usageFilterSchema = v.object(usageFilterFields);

export type UsageFilter = ValidationTypeValue<typeof usageFilterSchema>;

// Log lists default their range to the instance's log retention.
export let logFilterSchema = v.object({
  ...usageFilterFields,
  ids: filterValues,
  from: v.optional(v.date()),
  to: v.optional(v.date())
});

export type LogFilter = ValidationTypeValue<typeof logFilterSchema>;

export let usageGroupBys = [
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

export type UsageGroupBy = (typeof usageGroupBys)[number];

export let usageTimelineGroupBys = usageGroupBys.filter(
  (groupBy): groupBy is Exclude<UsageGroupBy, 'status' | 'error_code'> =>
    groupBy != 'status' && groupBy != 'error_code'
);

export type UsageTimelineGroupBy = (typeof usageTimelineGroupBys)[number];

export let usageOrderBys = ['requests', 'cost', 'tokens'] as const;

export type UsageOrderBy = (typeof usageOrderBys)[number];
