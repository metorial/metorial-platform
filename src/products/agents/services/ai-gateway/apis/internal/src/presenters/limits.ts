import type { LimitUsage, LimitUsageRead } from '@mtsrc/ai-gateway-module-limits';
import type { GatewayLimit } from '@mtsrc/ai-gateway-spec';

export let limitUsagePresenter = (usage: LimitUsage) => ({
  object: 'ai_gateway#limit_usage',

  limitId: usage.limitId,
  metric: usage.metric,
  amount: usage.amount,
  interval: usage.interval,
  mode: usage.mode,
  used: usage.used,
  windowStart: usage.windowStart,
  resetsAt: usage.resetsAt
});

let presentRecord = (record: Record<string, LimitUsage[]>) =>
  Object.fromEntries(
    Object.entries(record).map(([key, usage]) => [key, usage.map(limitUsagePresenter)])
  );

export let limitUsageReadPresenter = (read: LimitUsageRead) => ({
  object: 'ai_gateway#limit_usage_read',

  instance: read.instance.map(limitUsagePresenter),
  project: read.project.map(limitUsagePresenter),
  tokens: presentRecord(read.tokens),
  consumers: presentRecord(read.consumers)
});

export let consumerLimitsPresenter = (consumerLimits: {
  consumerRef: string;
  limits: GatewayLimit[];
  updatedAt: Date | null;
}) => ({
  object: 'ai_gateway#consumer_limits',

  consumerRef: consumerLimits.consumerRef,
  limits: consumerLimits.limits,
  updatedAt: consumerLimits.updatedAt
});
