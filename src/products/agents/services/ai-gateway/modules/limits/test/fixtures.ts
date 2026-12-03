import type { Dialect } from '@mtsrc/ai-gateway-dialects';
import {
  consumerLimitScopeId,
  emptyEffectiveRules,
  resolveInstanceSettings,
  type EffectiveLimit,
  type EffectiveLimitScope,
  type GatewayLimit,
  type GatewayPrincipal,
  type GatewayUsage,
  type PlatformLimit
} from '@mtsrc/ai-gateway-spec';
import { createLimitEventRecorder } from '../src/lib/events';
import { createGatewayLimiter } from '../src/lib/limiter';
import { createMemoryLimitStore, type LimitStore } from '../src/lib/store';

export let noon = Date.UTC(2026, 10, 20, 12, 0, 0);

export let createClock = (start = noon) => {
  let time = start;

  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
    set: (at: number) => {
      time = at;
    }
  };
};

export type LimitInput = Omit<GatewayLimit, 'id' | 'mode' | 'pool' | 'enforced'> &
  Partial<Pick<GatewayLimit, 'id' | 'mode' | 'pool' | 'enforced'>>;

export let withIds = (limits: LimitInput[] = [], prefix = 'lim'): EffectiveLimit[] =>
  limits.map((limit, i) => ({
    pool: 'member',
    enforced: false,
    rulesetId: `${prefix}_rules`,
    ...limit,
    id: limit.id ?? `${prefix}_${i}`,
    mode: limit.mode ?? 'enforce'
  }));

export let principalWith = (
  d: {
    token?: LimitInput[];
    consumer?: LimitInput[];
    instance?: LimitInput[];
    platform?: PlatformLimit[];
    tokenId?: string;
    consumerRef?: string;
    instanceId?: string;
    projectId?: string;
  } = {}
): GatewayPrincipal => {
  let tokenId = d.tokenId ?? 'agtk_1';
  let instanceId = d.instanceId ?? 'agin_1';
  let consumerRef = d.consumer ? (d.consumerRef ?? 'csm_1') : null;

  let limits: EffectiveLimitScope[] = [
    ...(d.token?.length
      ? [{ scope: 'token' as const, scopeId: tokenId, limits: withIds(d.token, 'tok') }]
      : []),
    ...(consumerRef && d.consumer?.length
      ? [
          {
            scope: 'consumer' as const,
            scopeId: consumerLimitScopeId({ instanceId, consumerRef }),
            limits: withIds(d.consumer, 'csm')
          }
        ]
      : []),
    ...(d.instance?.length
      ? [
          {
            scope: 'instance' as const,
            scopeId: instanceId,
            limits: withIds(d.instance, 'ins')
          }
        ]
      : [])
  ];

  return {
    token: {
      id: tokenId,
      kind: 'standard',
      consumerRef,
      metadata: {},
      playground: null
    },
    consumer: consumerRef ? { ref: consumerRef } : null,
    organization: { id: 'agor_1', ref: 'org' },
    project: {
      id: d.projectId ?? 'agpr_1',
      ref: 'project',
      platformLimits: d.platform ?? [],
      disabled: null,
      billingRestriction: null
    },
    instance: {
      id: instanceId,
      ref: 'instance',
      logRetentionDays: 30,
      settings: resolveInstanceSettings({})
    },
    rules: emptyEffectiveRules({ limits })
  };
};

export let usageOf = (input: number, output: number): GatewayUsage => ({
  input: { total: input, noCache: input, cacheRead: 0, cacheWrite: { total: 0, byTtl: [] } },
  output: { total: output, text: output, reasoning: 0 }
});

export let setupLimiter = (d: { store?: LimitStore; start?: number } = {}) => {
  let clock = createClock(d.start);
  let store = d.store ?? createMemoryLimitStore({ now: clock.now });
  let events = createLimitEventRecorder({ store, now: clock.now });
  let limiter = createGatewayLimiter({ store, events, now: clock.now });

  let constant = (value: number) => () => value;

  let acquire = (
    principal: GatewayPrincipal,
    opts: { dialect?: Dialect; estimate?: number | (() => number) } = {}
  ) =>
    limiter.acquire({
      principal,
      dialect: opts.dialect ?? 'openai_chat',
      estimateInputTokens:
        typeof opts.estimate == 'function' ? opts.estimate : constant(opts.estimate ?? 10)
    });

  let settle = (
    principal: GatewayPrincipal,
    opts: { input?: number; output?: number; costUsd?: number; metorialBilled?: boolean } = {}
  ) =>
    limiter.settle({
      principal,
      usage: usageOf(opts.input ?? 0, opts.output ?? 0),
      billedCostUsd: opts.costUsd ?? 0,
      metorialBilled: opts.metorialBilled ?? false
    });

  let drain = () =>
    events.drain({
      tripsBefore: Number.MAX_SAFE_INTEGER,
      usageBefore: Number.MAX_SAFE_INTEGER
    });

  return { clock, store, events, limiter, acquire, settle, drain };
};
