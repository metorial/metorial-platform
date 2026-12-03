import type {
  GatewayLimit,
  RulesetConfig,
  RulesetKind,
  RulesetTier
} from '@mtsrc/ai-gateway-spec';
import { describe, expect, it } from 'vitest';
import { buildRulesetChain, type RulesetReach } from '../src/lib/chain';
import { resolveEffectiveRules, resolveLimits, type LimitScopeIds } from '../src/lib/resolve';

let ids: LimitScopeIds = { instanceId: 'inst', tokenId: 'tok', consumerScopeId: 'inst:alice' };

let ruleset = (
  id: string,
  d: {
    kind?: RulesetKind;
    priority?: number;
    config?: RulesetConfig;
    limits?: GatewayLimit[];
  } = {}
) => ({
  id,
  kind: d.kind ?? 'shared',
  name: id,
  priority: d.priority ?? 0,
  revision: 1,
  config: d.config ?? {},
  modelAccessPolicy: null,
  limits: d.limits ?? []
});

let reach = (
  rs: ReturnType<typeof ruleset>,
  tier: RulesetTier,
  groupAssignmentId?: string
): RulesetReach => ({ ruleset: rs, tier, groupAssignmentId });

let limit = (id: string, d: Partial<GatewayLimit> & { amount: number }): GatewayLimit => ({
  id,
  metric: 'spend_usd',
  interval: '1mo',
  mode: 'enforce',
  pool: 'member',
  enforced: false,
  ...d
});

let global = (config: RulesetConfig = {}, limits: GatewayLimit[] = []) =>
  reach(ruleset('global', { kind: 'global', config, limits }), 'global');

let resolve = (reaches: RulesetReach[], scopeIds = ids) =>
  resolveEffectiveRules(buildRulesetChain(reaches), scopeIds);

describe('buildRulesetChain', () => {
  it('orders by tier, custom first, then priority', () => {
    let chain = buildRulesetChain([
      global(),
      reach(ruleset('legal', { priority: 2048 }), 'group', 'a1'),
      reach(ruleset('research', { priority: 1024 }), 'group', 'a2'),
      reach(ruleset('alice-custom', { kind: 'custom' }), 'consumer'),
      reach(ruleset('person', { priority: 0 }), 'consumer'),
      reach(ruleset('token-custom', { kind: 'custom' }), 'token')
    ]);

    expect(chain.map(entry => entry.id)).toEqual([
      'token-custom',
      'alice-custom',
      'person',
      'research',
      'legal',
      'global'
    ]);
  });

  it('counts a ruleset once, at its closest tier', () => {
    let research = ruleset('research');
    let chain = buildRulesetChain([
      reach(research, 'group', 'a1'),
      reach(research, 'consumer'),
      global()
    ]);

    expect(chain.map(entry => [entry.id, entry.tier])).toEqual([
      ['research', 'consumer'],
      ['global', 'global']
    ]);
  });

  it('keeps every group assignment of a ruleset for shared pools', () => {
    let research = ruleset('research');
    let chain = buildRulesetChain([
      reach(research, 'group', 'a1'),
      reach(research, 'group', 'a2')
    ]);

    expect(chain[0]!.groupAssignmentIds).toEqual(['a1', 'a2']);
  });
});

describe('resolveEffectiveRules', () => {
  it('uses built-in defaults when nothing is set', () => {
    let rules = resolve([global()]);

    expect(rules.guardrails).toBe(null);
    expect(rules.responseCache).toEqual({ enabled: false, ttlSeconds: 3600, scope: 'token' });
    expect(rules.promptCaching).toEqual({ mode: 'off', affinity: 'instance' });
    expect(rules.data).toEqual({ zdrRequired: false, contentLogging: false });
    expect(rules.sources.responseCache).toEqual([]);
  });

  it('lets the closest ruleset decide each unit on its own', () => {
    let rules = resolve([
      global({
        responseCache: { enabled: true, ttlSeconds: 600 },
        promptCaching: { mode: 'auto' }
      }),
      reach(ruleset('legal', { config: { responseCache: { enabled: false } } }), 'group', 'a1')
    ]);

    expect(rules.responseCache.enabled).toBe(false);
    expect(rules.promptCaching.mode).toBe('auto');
    expect(rules.sources.responseCache).toEqual([{ rulesetId: 'legal', enforced: false }]);
    expect(rules.sources.promptCaching).toEqual([{ rulesetId: 'global', enforced: false }]);
  });

  it('breaks ties within a tier by priority', () => {
    let rules = resolve([
      reach(
        ruleset('engineering', { priority: 2048, config: { promptCaching: { mode: 'off' } } }),
        'group',
        'a1'
      ),
      reach(
        ruleset('research', { priority: 1024, config: { promptCaching: { mode: 'auto' } } }),
        'group',
        'a2'
      ),
      global()
    ]);

    expect(rules.promptCaching.mode).toBe('auto');
  });

  it('locks caching to an enforced value over closer rulesets', () => {
    let rules = resolve([
      global({ responseCache: { enabled: false, enforced: true } }),
      reach(
        ruleset('research', { config: { responseCache: { enabled: true } } }),
        'group',
        'a1'
      ),
      reach(
        ruleset('custom', { kind: 'custom', config: { responseCache: { enabled: true } } }),
        'token'
      )
    ]);

    expect(rules.responseCache.enabled).toBe(false);
    expect(rules.sources.responseCache).toEqual([{ rulesetId: 'global', enforced: true }]);
  });

  it('ignores enforced on custom rulesets', () => {
    let rules = resolve([
      global({ responseCache: { enabled: true } }),
      reach(
        ruleset('research', { config: { responseCache: { enabled: false } } }),
        'group',
        'a1'
      ),
      reach(
        ruleset('custom', {
          kind: 'custom',
          config: { promptCaching: { mode: 'auto', enforced: true } }
        }),
        'token'
      )
    ]);

    expect(rules.sources.promptCaching).toEqual([{ rulesetId: 'custom', enforced: false }]);
  });

  it('requires ZDR when any enforced ruleset requires it', () => {
    let rules = resolve([
      global({ data: { zdr: { required: false } } }),
      reach(
        ruleset('eu', { config: { data: { zdr: { required: true, enforced: true } } } }),
        'group',
        'a1'
      ),
      reach(
        ruleset('custom', { kind: 'custom', config: { data: { zdr: { required: false } } } }),
        'token'
      )
    ]);

    expect(rules.data.zdrRequired).toBe(true);
    expect(rules.sources['data.zdr']).toEqual([{ rulesetId: 'eu', enforced: true }]);
  });

  it('turns content logging off when an enforced ruleset turns it off', () => {
    let rules = resolve([
      global({ data: { contentLogging: { enabled: true, enforced: true } } }),
      reach(
        ruleset('legal', {
          config: { data: { contentLogging: { enabled: false, enforced: true } } }
        }),
        'group',
        'a1'
      )
    ]);

    expect(rules.data.contentLogging).toBe(false);
  });
});

describe('guardrails', () => {
  it('resolves each check on its own', () => {
    let rules = resolve([
      global({ guardrails: { pii: { input: 'redact' }, secrets: { input: 'block' } } }),
      reach(
        ruleset('research', { config: { guardrails: { pii: { input: 'flag' } } } }),
        'group',
        'a1'
      )
    ]);

    expect(rules.guardrails?.policy).toEqual({
      pii: { input: 'flag' },
      secrets: { input: 'block' }
    });
  });

  it('treats null as explicitly off', () => {
    let rules = resolve([
      global({ guardrails: { secrets: { input: 'block' } } }),
      reach(ruleset('research', { config: { guardrails: { secrets: null } } }), 'group', 'a1')
    ]);

    expect(rules.guardrails).toBe(null);
    expect(rules.sources['guardrails.secrets']).toEqual([
      { rulesetId: 'research', enforced: false }
    ]);
  });

  it('applies the stricter of an enforced check and the resolved one', () => {
    let rules = resolve([
      global({ guardrails: { pii: { input: 'redact', types: ['email'], enforced: true } } }),
      reach(
        ruleset('custom', {
          kind: 'custom',
          config: { guardrails: { pii: { input: 'flag', types: ['phone'] } } }
        }),
        'token'
      )
    ]);

    expect(rules.guardrails?.policy.pii).toEqual({
      input: 'redact',
      types: ['phone', 'email']
    });
    expect(rules.sources['guardrails.pii']).toEqual([
      { rulesetId: 'custom', enforced: false },
      { rulesetId: 'global', enforced: true }
    ]);
  });

  it('keeps an enforced check on even when a closer ruleset turns it off', () => {
    let rules = resolve([
      global({ guardrails: { secrets: { input: 'block', enforced: true } } }),
      reach(ruleset('research', { config: { guardrails: { secrets: null } } }), 'group', 'a1')
    ]);

    expect(rules.guardrails?.policy.secrets).toEqual({ input: 'block' });
  });

  it('inherits blocked terms down the chain until a ruleset stops it', () => {
    let terms = (input: 'block' | 'flag', list: string[], includeInherited?: boolean) => ({
      guardrails: { blockedTerms: { input, terms: list, includeInherited } }
    });

    let rules = resolve([
      global(terms('flag', ['global-term'])),
      reach(
        ruleset('legal', { priority: 2, config: terms('flag', ['legal-term'], false) }),
        'group',
        'a1'
      ),
      reach(
        ruleset('research', { priority: 1, config: terms('block', ['research-term']) }),
        'group',
        'a2'
      )
    ]);

    expect(rules.guardrails?.policy.blockedTerms).toEqual({
      input: 'block',
      terms: ['research-term', 'legal-term']
    });
  });

  it('always adds enforced blocked terms', () => {
    let rules = resolve([
      global({
        guardrails: { blockedTerms: { input: 'block', terms: ['project-x'], enforced: true } }
      }),
      reach(
        ruleset('research', {
          config: {
            guardrails: {
              blockedTerms: { input: 'flag', terms: ['foo'], includeInherited: false }
            }
          }
        }),
        'group',
        'a1'
      )
    ]);

    expect(rules.guardrails?.policy.blockedTerms).toEqual({
      input: 'block',
      terms: ['foo', 'project-x']
    });
  });

  it('gives the same key for the same policy', () => {
    let config: RulesetConfig = { guardrails: { secrets: { input: 'block' } } };

    expect(resolve([global(config)]).guardrails?.key).toBe(
      resolve([reach(ruleset('other', { config }), 'group', 'a1')]).guardrails?.key
    );
  });
});

describe('limits', () => {
  let limitsFor = (reaches: RulesetReach[], scopeIds = ids) =>
    resolveLimits(buildRulesetChain(reaches), scopeIds).map(scope => ({
      scope: scope.scope,
      scopeId: scope.scopeId,
      limits: scope.limits.map(item => item.id)
    }));

  it('lets the closest per-member limit override by metric and interval', () => {
    let scopes = limitsFor([
      global({}, [
        limit('g-month', { amount: 50 }),
        limit('g-day', { amount: 5, interval: '1d' })
      ]),
      reach(
        ruleset('research', { limits: [limit('r-month', { amount: 500 })] }),
        'group',
        'a1'
      )
    ]);

    expect(scopes).toEqual([
      { scope: 'consumer', scopeId: 'inst:alice', limits: ['r-month', 'g-day'] }
    ]);
  });

  it('always counts enforced per-member limits', () => {
    let scopes = limitsFor([
      global({}, [limit('g-month', { amount: 50, enforced: true })]),
      reach(
        ruleset('research', { limits: [limit('r-month', { amount: 500 })] }),
        'group',
        'a1'
      )
    ]);

    expect(scopes[0]!.limits).toEqual(['r-month', 'g-month']);
  });

  it('stacks token limits on top of the person', () => {
    let scopes = limitsFor([
      global({}, [limit('g-month', { amount: 50 })]),
      reach(
        ruleset('tc', { kind: 'custom', limits: [limit('t-month', { amount: 1000 })] }),
        'token'
      )
    ]);

    expect(scopes).toEqual([
      { scope: 'token', scopeId: 'tok', limits: ['t-month'] },
      { scope: 'consumer', scopeId: 'inst:alice', limits: ['g-month'] }
    ]);
  });

  it('gives each group assignment its own shared pool, and global the instance pool', () => {
    let research = ruleset('research', {
      priority: 1,
      limits: [limit('r-pool', { amount: 5000, pool: 'shared' })]
    });
    let legal = ruleset('legal', {
      priority: 2,
      limits: [limit('l-pool', { amount: 100, pool: 'shared' })]
    });

    let scopes = limitsFor([
      global({}, [limit('g-pool', { amount: 10000, pool: 'shared' })]),
      reach(research, 'group', 'a1'),
      reach(research, 'group', 'a2'),
      reach(legal, 'group', 'a3')
    ]);

    expect(scopes).toEqual([
      { scope: 'assignment', scopeId: 'a1', limits: ['r-pool'] },
      { scope: 'assignment', scopeId: 'a2', limits: ['r-pool'] },
      { scope: 'assignment', scopeId: 'a3', limits: ['l-pool'] },
      { scope: 'instance', scopeId: 'inst', limits: ['g-pool'] }
    ]);
  });

  it('counts per-member limits against the token when there is no consumer', () => {
    let scopes = limitsFor([global({}, [limit('g-month', { amount: 50 })])], {
      ...ids,
      consumerScopeId: null
    });

    expect(scopes).toEqual([{ scope: 'token', scopeId: 'tok', limits: ['g-month'] }]);
  });

  it('tags limits with their ruleset', () => {
    let rules = resolve([global({}, [limit('g-month', { amount: 50 })])]);

    expect(rules.limits[0]!.limits[0]!.rulesetId).toBe('global');
  });
});
