import { v, type ValidationTypeValue } from '@lowerdeck/validation';

export let gatewayLimitMetrics = ['requests', 'tokens', 'spend_usd'] as const;
export let gatewayLimitIntervals = ['1m', '1h', '1d', '1mo'] as const;
export let gatewayLimitModes = ['enforce', 'monitor'] as const;

export let gatewayLimitPools = ['member', 'shared'] as const;

export let maxLimitsPerOwner = 24;
export let maxLimitAlertsPerInstance = 1000;
export let maxLimitNameLength = 100;

export type GatewayLimitMetric = (typeof gatewayLimitMetrics)[number];
export type GatewayLimitInterval = (typeof gatewayLimitIntervals)[number];
export type GatewayLimitMode = (typeof gatewayLimitModes)[number];
export type GatewayLimitPool = (typeof gatewayLimitPools)[number];

export let limitNameSchema = v.string({
  modifiers: [v.minLength(1), v.maxLength(maxLimitNameLength)]
});

export let limitMetricSchema = v.enumOf(gatewayLimitMetrics);

export let limitAmountSchema = v.number({ modifiers: [v.positive()] });

export let limitIntervalSchema = v.enumOf(gatewayLimitIntervals);

export let limitModeSchema = v.enumOf(gatewayLimitModes);

export let limitPoolSchema = v.enumOf(gatewayLimitPools);

export let limitInputSchema = v.object({
  name: v.optional(v.nullable(limitNameSchema)),
  metric: limitMetricSchema,
  amount: limitAmountSchema,
  interval: limitIntervalSchema,
  mode: v.optional(limitModeSchema),
  pool: v.optional(limitPoolSchema),
  enforced: v.optional(v.boolean())
});

export type GatewayLimitInput = ValidationTypeValue<typeof limitInputSchema>;

export let gatewayLimitSchema = v.object({
  id: v.string(),
  metric: limitMetricSchema,
  amount: limitAmountSchema,
  interval: limitIntervalSchema,
  mode: limitModeSchema,
  pool: limitPoolSchema,
  enforced: v.boolean()
});

export type GatewayLimit = ValidationTypeValue<typeof gatewayLimitSchema>;

// Per-member limits of a consumer share one counter across all of their tokens.
export let consumerLimitScopeId = (d: { instanceId: string; consumerRef: string }) =>
  `${d.instanceId}:${d.consumerRef}`;

export let limitIntervalFromDb = {
  minute: '1m',
  hour: '1h',
  day: '1d',
  month: '1mo'
} as const satisfies Record<string, GatewayLimitInterval>;

export type LimitIntervalDb = keyof typeof limitIntervalFromDb;

export let limitIntervalToDb: Record<GatewayLimitInterval, LimitIntervalDb> = {
  '1m': 'minute',
  '1h': 'hour',
  '1d': 'day',
  '1mo': 'month'
};

export let toGatewayLimit = (limit: {
  id: string;
  metric: GatewayLimitMetric;
  amount: number;
  interval: LimitIntervalDb;
  mode: GatewayLimitMode;
  pool: GatewayLimitPool;
  enforced: boolean;
}): GatewayLimit => ({
  id: limit.id,
  metric: limit.metric,
  amount: limit.amount,
  interval: limitIntervalFromDb[limit.interval],
  mode: limit.mode,
  pool: limit.pool,
  enforced: limit.enforced
});

// Platform limits come from Metorial's plans (e.g. free projects get N tokens a day). Requests
// and tokens count all of a project's traffic; spend only counts what Metorial bills, because
// traffic over the customer's own provider keys costs Metorial nothing.
export let platformLimitMetrics = ['requests', 'tokens', 'metorial_spend_usd'] as const;

export type PlatformLimitMetric = (typeof platformLimitMetrics)[number];

export let platformLimitSchema = v.object({
  metric: v.enumOf(platformLimitMetrics),
  amount: v.number({ modifiers: [v.minValue(0)] }),
  intervalSeconds: v.number({
    modifiers: [v.integer(), v.minValue(1), v.maxValue(60 * 60 * 24)]
  })
});

export let platformLimitsSchema = v.array(platformLimitSchema, {
  modifiers: [v.maxLength(20)]
});

export type PlatformLimit = ValidationTypeValue<typeof platformLimitSchema>;
