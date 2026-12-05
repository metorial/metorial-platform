import type {
  GatewayLimit,
  GatewayLimitInterval,
  GatewayLimitMetric,
  GatewayLimitMode,
  PlatformLimit,
  PlatformLimitMetric
} from '@mtsrc/ai-gateway-spec';
import {
  platformLimitId,
  rulesForScopes,
  microUsdPerUsd,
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

export type LimitUsageSubject = GatewayLimit & {
  scope: TenantLimitScope;
  scopeId: string;
};

export type LimitUsageRead = {
  limits: Map<string, LimitUsage>;
  project: LimitUsage[];
};

let ruleRef = (scope: string, scopeId: string, limitId: string) =>
  `${scope}|${scopeId}|${limitId}`;

let fromCounter = (rule: LimitRule, value: number) =>
  rule.metric == 'spend' ? value / microUsdPerUsd : value;

let groupByScope = (limits: LimitUsageSubject[]): TenantLimits[] => {
  let groups = new Map<string, TenantLimits>();

  for (let limit of limits) {
    let key = `${limit.scope}|${limit.scopeId}`;
    let group = groups.get(key);

    if (!group) {
      group = { scope: limit.scope, scopeId: limit.scopeId, limits: [] };
      groups.set(key, group);
    }

    group.limits.push(limit);
  }

  return [...groups.values()];
};

// Reads counters without incrementing them. Counters only move when requests are admitted and
// settled, so `used` trails reality while streams are still open.
export let readLimitUsage = async (d: {
  store: LimitStore;
  now: number;
  project: { id: string; platformLimits: PlatformLimit[] };
  limits: LimitUsageSubject[];
}): Promise<LimitUsageRead> => {
  let rules = rulesForScopes({
    tenantScopes: groupByScope(d.limits),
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
    rule: LimitRule,
    limit: Omit<LimitUsage, 'used' | 'windowStart' | 'resetsAt'>
  ): LimitUsage => ({
    ...limit,
    used: counters ? fromCounter(rule, counters.get(rule.key) ?? 0) : null,
    windowStart: new Date(rule.window.start),
    resetsAt: new Date(rule.window.end)
  });

  return {
    limits: new Map(
      d.limits.map(limit => [
        limit.id,
        present(ruleOf.get(ruleRef(limit.scope, limit.scopeId, limit.id))!, {
          limitId: limit.id,
          metric: limit.metric,
          amount: limit.amount,
          interval: limit.interval,
          mode: limit.mode
        })
      ])
    ),
    project: d.project.platformLimits.map((limit, index) =>
      present(ruleOf.get(ruleRef('project', d.project.id, platformLimitId(index)))!, {
        limitId: null,
        metric: limit.metric,
        amount: limit.amount,
        interval: null,
        mode: 'enforce'
      })
    )
  };
};
