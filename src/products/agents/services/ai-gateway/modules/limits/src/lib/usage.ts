import type {
  GatewayLimit,
  GatewayLimitInterval,
  GatewayLimitMetric,
  GatewayLimitMode,
  PlatformLimit,
  PlatformLimitMetric
} from '@mtsrc/ai-gateway-spec';
import {
  consumerScopeId,
  microUsdPerUsd,
  platformLimitId,
  rulesForScopes,
  type LimitRule,
  type TenantLimits,
  type TenantLimitScope
} from './rules';
import type { LimitStore } from './store';

export type LimitUsage = {
  limitId: string | null;
  metric: GatewayLimitMetric | PlatformLimitMetric;
  amount: number;
  interval: GatewayLimitInterval | null;
  mode: GatewayLimitMode;
  used: number | null;
  windowStart: Date;
  resetsAt: Date;
};

export type LimitUsageRead = {
  instance: LimitUsage[];
  project: LimitUsage[];
  tokens: Record<string, LimitUsage[]>;
  consumers: Record<string, LimitUsage[]>;
};

let ruleRef = (scope: string, scopeId: string, limitId: string) =>
  `${scope}|${scopeId}|${limitId}`;

let fromCounter = (rule: LimitRule, value: number) =>
  rule.metric == 'spend' ? value / microUsdPerUsd : value;

// Reads counters without incrementing them. Counters only move when requests are admitted and
// settled, so `used` trails reality while streams are still open.
export let readLimitUsage = async (d: {
  store: LimitStore;
  now: number;
  project: { id: string; platformLimits: PlatformLimit[] };
  instance: { id: string; limits: GatewayLimit[] };
  tokens: { id: string; limits: GatewayLimit[] }[];
  consumers: { ref: string; limits: GatewayLimit[] }[];
}): Promise<LimitUsageRead> => {
  let instanceScope: TenantLimits = {
    scope: 'instance',
    scopeId: d.instance.id,
    limits: d.instance.limits
  };
  let tokenScopes: TenantLimits[] = d.tokens.map(token => ({
    scope: 'token',
    scopeId: token.id,
    limits: token.limits
  }));
  let consumerScopes: TenantLimits[] = d.consumers.map(consumer => ({
    scope: 'consumer',
    scopeId: consumerScopeId({ instanceId: d.instance.id, consumerRef: consumer.ref }),
    limits: consumer.limits
  }));

  let rules = rulesForScopes({
    tenantScopes: [instanceScope, ...tokenScopes, ...consumerScopes],
    platformLimits: d.project.platformLimits,
    projectId: d.project.id,
    now: d.now
  });

  let ruleOf = new Map<string, LimitRule>();
  for (let rule of rules) {
    for (let limitId of rule.limitIds)
      ruleOf.set(ruleRef(rule.scope, rule.scopeId, limitId), rule);
  }

  let counters: Map<string, number> | null;
  try {
    let values = await d.store.read(rules.map(rule => rule.key));
    counters = new Map(rules.map((rule, i) => [rule.key, values[i] ?? 0]));
  } catch (error) {
    console.error('[ai-gateway] Could not read limit counters', error);
    counters = null;
  }

  let present = (
    scope: TenantLimitScope | 'project',
    scopeId: string,
    limit: Omit<LimitUsage, 'used' | 'windowStart' | 'resetsAt'> & { ref: string }
  ): LimitUsage => {
    let rule = ruleOf.get(ruleRef(scope, scopeId, limit.ref))!;

    return {
      limitId: limit.limitId,
      metric: limit.metric,
      amount: limit.amount,
      interval: limit.interval,
      mode: limit.mode,
      used: counters ? fromCounter(rule, counters.get(rule.key) ?? 0) : null,
      windowStart: new Date(rule.window.start),
      resetsAt: new Date(rule.window.end)
    };
  };

  let presentTenant = (scope: TenantLimits) =>
    scope.limits.map(limit =>
      present(scope.scope, scope.scopeId, {
        ref: limit.id,
        limitId: limit.id,
        metric: limit.metric,
        amount: limit.amount,
        interval: limit.interval,
        mode: limit.mode
      })
    );

  return {
    instance: presentTenant(instanceScope),
    project: d.project.platformLimits.map((limit, index) =>
      present('project', d.project.id, {
        ref: platformLimitId(index),
        limitId: null,
        metric: limit.metric,
        amount: limit.amount,
        interval: null,
        mode: 'enforce'
      })
    ),
    tokens: Object.fromEntries(
      d.tokens.map((token, i) => [token.id, presentTenant(tokenScopes[i]!)])
    ),
    consumers: Object.fromEntries(
      d.consumers.map((consumer, i) => [consumer.ref, presentTenant(consumerScopes[i]!)])
    )
  };
};
