import { describe, expect, it } from 'vitest';
import { limitRules, onlyMetorialBilled, rulesForScopes } from '../src/lib/rules';
import { noon, principalWith } from './fixtures';

describe('limitRules', () => {
  it('has no rules without limits', () => {
    expect(limitRules(principalWith(), noon)).toEqual([]);
  });

  it('builds token, instance and project rules with their own counters', () => {
    let rules = limitRules(
      principalWith({
        token: [{ metric: 'requests', amount: 10, interval: '1m' }],
        instance: [{ metric: 'requests', amount: 100, interval: '1m' }],
        platform: [{ metric: 'requests', amount: 1000, intervalSeconds: 60 }]
      }),
      noon
    );

    expect(rules.map(rule => [rule.scope, rule.scopeId, rule.amount])).toEqual([
      ['token', 'agtk_1', 10],
      ['instance', 'agin_1', 100],
      ['project', 'agpr_1', 1000]
    ]);
    expect(new Set(rules.map(rule => rule.key)).size).toBe(3);
  });

  it('counts spend in micro-USD and floors fractional request and token amounts', () => {
    let rules = limitRules(
      principalWith({
        token: [
          { metric: 'spend_usd', amount: 12.345678, interval: '1mo' },
          { metric: 'tokens', amount: 1000.9, interval: '1h' },
          { metric: 'requests', amount: 5.5, interval: '1d' }
        ]
      }),
      noon
    );

    expect(rules.map(rule => [rule.metric, rule.amount, rule.period])).toEqual([
      ['spend', 12_345_678, 'month'],
      ['tokens', 1000, 'hour'],
      ['requests', 5, 'day']
    ]);
  });

  it('keeps the strictest of duplicate limits', () => {
    let rules = limitRules(
      principalWith({
        token: [
          { metric: 'requests', amount: 50, interval: '1m' },
          { metric: 'requests', amount: 20, interval: '1m' },
          { metric: 'requests', amount: 30, interval: '1m' },
          { metric: 'requests', amount: 500, interval: '1h' }
        ]
      }),
      noon
    );

    expect(rules.map(rule => [rule.amount, rule.period])).toEqual([
      [20, 'minute'],
      [500, 'hour']
    ]);
  });

  it('moves counters to a new key in every window', () => {
    let principal = principalWith({
      token: [{ metric: 'requests', amount: 1, interval: '1m' }]
    });

    let first = limitRules(principal, noon)[0]!;
    let sameMinute = limitRules(principal, noon + 59_999)[0]!;
    let nextMinute = limitRules(principal, noon + 60_000)[0]!;

    expect(sameMinute.key).toBe(first.key);
    expect(nextMinute.key).not.toBe(first.key);
    expect(nextMinute.window.start).toBe(first.window.end);
  });

  it('maps platform limits to rules and marks Metorial spend', () => {
    let rules = limitRules(
      principalWith({
        platform: [
          { metric: 'tokens', amount: 100_000, intervalSeconds: 86_400 },
          { metric: 'metorial_spend_usd', amount: 5, intervalSeconds: 86_400 }
        ]
      }),
      noon
    );

    expect(
      rules.map(rule => [rule.metric, rule.amount, rule.period, rule.platformMetric])
    ).toEqual([
      ['tokens', 100_000, 'day', 'tokens'],
      ['spend', 5_000_000, 'day', 'metorial_spend_usd']
    ]);
    expect(rules.map(onlyMetorialBilled)).toEqual([false, true]);
    expect(rules[0]!.window).toEqual({
      start: Date.UTC(2026, 10, 20),
      end: Date.UTC(2026, 10, 21)
    });
  });

  it('keeps the lowest enforced amount when monitor and enforced limits share a counter', () => {
    let [rule] = limitRules(
      principalWith({
        token: [
          { id: 'budget', metric: 'spend_usd', amount: 5, interval: '1mo', mode: 'monitor' },
          { id: 'cap', metric: 'spend_usd', amount: 20, interval: '1mo' },
          { id: 'warn', metric: 'spend_usd', amount: 50, interval: '1mo', mode: 'monitor' }
        ]
      }),
      noon
    );

    expect(rule).toMatchObject({
      amount: 20_000_000,
      enforce: true,
      limitIds: ['budget', 'cap', 'warn']
    });
  });

  it('only enforces a counter if one of its limits does', () => {
    let rules = limitRules(
      principalWith({
        token: [
          { id: 'a', metric: 'requests', amount: 50, interval: '1m', mode: 'monitor' },
          { id: 'b', metric: 'requests', amount: 20, interval: '1m', mode: 'monitor' },
          { id: 'c', metric: 'tokens', amount: 1000, interval: '1m' }
        ]
      }),
      noon
    );

    expect(rules.map(rule => [rule.metric, rule.amount, rule.enforce, rule.limitIds])).toEqual(
      [
        ['requests', 20, false, ['a', 'b']],
        ['tokens', 1000, true, ['c']]
      ]
    );
  });

  it('shares consumer counters across every token of the consumer', () => {
    let consumer = [{ metric: 'requests' as const, amount: 10, interval: '1d' as const }];
    let first = limitRules(principalWith({ tokenId: 'agtk_a', consumer }), noon);
    let second = limitRules(principalWith({ tokenId: 'agtk_b', consumer }), noon);
    let otherInstance = limitRules(
      principalWith({ tokenId: 'agtk_c', instanceId: 'agin_2', consumer }),
      noon
    );

    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ scope: 'consumer', scopeId: 'agin_1:csm_1' });
    expect(second[0]!.key).toBe(first[0]!.key);
    expect(otherInstance[0]!.key).not.toBe(first[0]!.key);
  });

  it('builds the same rules from stored limits as from a principal', () => {
    let principal = principalWith({
      token: [{ metric: 'tokens', amount: 100, interval: '1h' }],
      consumer: [{ metric: 'spend_usd', amount: 3, interval: '1mo' }],
      instance: [{ metric: 'requests', amount: 10, interval: '1m' }],
      platform: [{ metric: 'requests', amount: 5, intervalSeconds: 60 }]
    });

    let fromScopes = rulesForScopes({
      tenantScopes: [
        { scope: 'token', scopeId: 'agtk_1', limits: principal.token.limits },
        { scope: 'consumer', scopeId: 'agin_1:csm_1', limits: principal.consumer!.limits },
        { scope: 'instance', scopeId: 'agin_1', limits: principal.instance.limits }
      ],
      platformLimits: principal.project.platformLimits,
      projectId: 'agpr_1',
      now: noon
    });

    expect(fromScopes).toEqual(limitRules(principal, noon));
  });

  it('keeps the counter when a limit amount or mode changes', () => {
    let before = limitRules(
      principalWith({ token: [{ id: 'x', metric: 'tokens', amount: 100, interval: '1d' }] }),
      noon
    );
    let after = limitRules(
      principalWith({
        token: [{ id: 'y', metric: 'tokens', amount: 500, interval: '1d', mode: 'monitor' }]
      }),
      noon
    );

    expect(after[0]!.key).toBe(before[0]!.key);
  });

  it('never shares counters between tokens, instances or projects with the same id', () => {
    let rules = limitRules(
      principalWith({
        tokenId: 'same',
        instanceId: 'same',
        projectId: 'same',
        token: [{ metric: 'tokens', amount: 1, interval: '1d' }],
        instance: [{ metric: 'tokens', amount: 1, interval: '1d' }],
        platform: [{ metric: 'tokens', amount: 1, intervalSeconds: 86_400 }]
      }),
      noon
    );

    expect(new Set(rules.map(rule => rule.key)).size).toBe(3);
  });
});
