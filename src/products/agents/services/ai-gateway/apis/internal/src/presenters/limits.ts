import type { Consumer, GatewayToken, Limit } from '@mtsrc/ai-gateway-db';
import type { LimitUsage, LimitUsageRead } from '@mtsrc/ai-gateway-module-limits';
import { limitIntervalFromDb } from '@mtsrc/ai-gateway-spec';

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

export let limitUsageReadPresenter = (read: LimitUsageRead) => ({
  object: 'ai_gateway#limit_usage_read',

  project: read.project.map(limitUsagePresenter),
  limits: Object.fromEntries(
    [...read.limits].map(([limitId, usage]) => [limitId, limitUsagePresenter(usage)])
  )
});

export let limitPresenter = (
  limit: Limit & {
    token: GatewayToken | null;
    consumer: Consumer | null;
    _count?: { alerts: number };
  },
  usage: LimitUsage | null
) => ({
  object: 'ai_gateway#limit',

  id: limit.id,
  name: limit.name,
  scope: limit.scope,
  token: limit.token ? { id: limit.token.id, name: limit.token.name } : null,
  consumerRef: limit.consumer?.ref ?? null,

  metric: limit.metric,
  amount: limit.amount,
  interval: limitIntervalFromDb[limit.interval],
  mode: limit.mode,

  alertCount: limit._count?.alerts ?? 0,
  usage: usage && limitUsagePresenter(usage),

  createdByRef: limit.createdByRef,
  createdAt: limit.createdAt,
  updatedAt: limit.updatedAt
});
