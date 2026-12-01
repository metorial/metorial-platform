import type {
  GatewayLimit,
  GatewayPrincipal,
  PlatformLimit,
  PlatformLimitMetric
} from '@mtsrc/ai-gateway-spec';
import {
  fixedWindow,
  intervalPeriod,
  intervalWindow,
  secondsPeriod,
  type LimitWindow
} from './windows';

export let microUsdPerUsd = 1_000_000;

export type LimitScope = 'token' | 'consumer' | 'instance' | 'project';

export type TenantLimitScope = 'token' | 'consumer' | 'instance';

export type LimitMetric = 'requests' | 'tokens' | 'spend';

export type LimitRule = {
  key: string;
  scope: LimitScope;
  scopeId: string;
  metric: LimitMetric;

  // Counter units: spend is counted in micro-USD so Redis can use integer increments.
  amount: number;
  enforce: boolean;
  period: string;
  window: LimitWindow;

  limitIds: string[];
  platformMetric: PlatformLimitMetric | null;
};

export type TenantLimits = {
  scope: TenantLimitScope;
  scopeId: string;
  limits: GatewayLimit[];
};

let counterAmount = (metric: LimitMetric, amount: number) =>
  metric == 'spend' ? Math.round(amount * microUsdPerUsd) : Math.floor(amount);

let counterKey = (d: {
  scope: LimitScope;
  scopeId: string;
  metric: LimitMetric;
  label: string;
  window: LimitWindow;
}) => `aigw:lim:c:${d.scope}:${d.scopeId}:${d.metric}:${d.label}:${d.window.start}`;

let platformMetrics: Record<PlatformLimitMetric, LimitMetric> = {
  requests: 'requests',
  tokens: 'tokens',
  metorial_spend_usd: 'spend'
};

export let limitMetric = (limit: Pick<GatewayLimit, 'metric'>): LimitMetric =>
  limit.metric == 'spend_usd' ? 'spend' : limit.metric;

// Plan limits have no ids of their own; rules refer to them by position.
export let platformLimitId = (index: number) => `plan:${index}`;

export let consumerScopeId = (d: { instanceId: string; consumerRef: string }) =>
  `${d.instanceId}:${d.consumerRef}`;

export let principalLimitScopes = (principal: GatewayPrincipal): TenantLimits[] => [
  { scope: 'token', scopeId: principal.token.id, limits: principal.token.limits },
  ...(principal.consumer
    ? [
        {
          scope: 'consumer' as const,
          scopeId: consumerScopeId({
            instanceId: principal.instance.id,
            consumerRef: principal.consumer.ref
          }),
          limits: principal.consumer.limits
        }
      ]
    : []),
  { scope: 'instance', scopeId: principal.instance.id, limits: principal.instance.limits }
];

// Limits of one scope with the same metric and interval share one counter. The rule keeps the
// lowest enforced amount and enforces if any of them does, so a monitor limit next to an
// enforced one costs no extra key and reads the same usage.
export let rulesForScopes = (d: {
  tenantScopes: TenantLimits[];
  platformLimits: PlatformLimit[];
  projectId: string;
  now: number;
}): LimitRule[] => {
  let rules = new Map<string, LimitRule>();

  let add = (rule: Omit<LimitRule, 'key'>, label: string) => {
    let key = counterKey({ ...rule, label });
    let existing = rules.get(key);

    if (!existing) {
      rules.set(key, { ...rule, key });
      return;
    }

    existing.limitIds.push(...rule.limitIds);

    if (rule.enforce == existing.enforce) {
      existing.amount = Math.min(existing.amount, rule.amount);
    } else if (rule.enforce) {
      existing.amount = rule.amount;
      existing.enforce = true;
    }
  };

  for (let { scope, scopeId, limits } of d.tenantScopes) {
    for (let limit of limits) {
      let metric = limitMetric(limit);

      add(
        {
          scope,
          scopeId,
          metric,
          amount: counterAmount(metric, limit.amount),
          enforce: limit.mode == 'enforce',
          period: intervalPeriod(limit.interval),
          window: intervalWindow(limit.interval, d.now),
          limitIds: [limit.id],
          platformMetric: null
        },
        limit.interval
      );
    }
  }

  for (let [index, limit] of d.platformLimits.entries()) {
    let metric = platformMetrics[limit.metric];

    add(
      {
        scope: 'project',
        scopeId: d.projectId,
        metric,
        amount: counterAmount(metric, limit.amount),
        enforce: true,
        period: secondsPeriod(limit.intervalSeconds),
        window: fixedWindow(limit.intervalSeconds * 1000, d.now),
        limitIds: [platformLimitId(index)],
        platformMetric: limit.metric
      },
      `${limit.intervalSeconds}s`
    );
  }

  return [...rules.values()];
};

export let limitRules = (principal: GatewayPrincipal, now: number): LimitRule[] =>
  rulesForScopes({
    tenantScopes: principalLimitScopes(principal),
    platformLimits: principal.project.platformLimits,
    projectId: principal.project.id,
    now
  });

export let onlyMetorialBilled = (rule: LimitRule) =>
  rule.platformMetric == 'metorial_spend_usd';
