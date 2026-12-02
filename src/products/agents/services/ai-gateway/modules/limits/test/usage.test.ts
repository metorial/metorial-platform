import { describe, expect, it, vi } from 'vitest';
import { readLimitUsage } from '../src/lib/usage';
import { createMemoryLimitStore, type LimitStore } from '../src/lib/store';
import { noon, principalWith, setupLimiter, withIds } from './fixtures';

let project = (
  platformLimits: Parameters<typeof readLimitUsage>[0]['project']['platformLimits']
) => ({
  id: 'agpr_1',
  platformLimits
});

describe('readLimitUsage', () => {
  it('reads every scope in one store call and converts spend to USD', async () => {
    let { settle, acquire, store } = setupLimiter();
    let read = vi.spyOn(store, 'read');
    let principal = principalWith({
      token: [{ id: 'tok_spend', metric: 'spend_usd', amount: 10, interval: '1mo' }],
      consumer: [{ id: 'csm_req', metric: 'requests', amount: 100, interval: '1d' }],
      instance: [
        { id: 'ins_tokens', metric: 'tokens', amount: 1000, interval: '1h', mode: 'monitor' }
      ],
      platform: [{ metric: 'requests', amount: 50, intervalSeconds: 86_400 }]
    });

    await acquire(principal);
    await settle(principal, { input: 30, output: 20, costUsd: 1.25 });
    read.mockClear();

    let usage = await readLimitUsage({
      store,
      now: noon,
      project: project(principal.project.platformLimits),
      limits: [
        ...principal.token.limits.map(limit => ({
          ...limit,
          scope: 'token' as const,
          scopeId: 'agtk_1'
        })),
        ...principal.consumer!.limits.map(limit => ({
          ...limit,
          scope: 'consumer' as const,
          scopeId: 'agin_1:csm_1'
        })),
        ...principal.instance.limits.map(limit => ({
          ...limit,
          scope: 'instance' as const,
          scopeId: 'agin_1'
        }))
      ]
    });

    expect(read).toHaveBeenCalledTimes(1);
    expect(usage.limits.get('tok_spend')).toEqual({
      limitId: 'tok_spend',
      metric: 'spend_usd',
      amount: 10,
      interval: '1mo',
      mode: 'enforce',
      used: 1.25,
      windowStart: new Date(Date.UTC(2026, 10, 1)),
      resetsAt: new Date(Date.UTC(2026, 11, 1))
    });
    expect(usage.limits.get('csm_req')).toMatchObject({ used: 1 });
    expect(usage.limits.get('ins_tokens')).toMatchObject({
      mode: 'monitor',
      used: 50,
      windowStart: new Date(noon),
      resetsAt: new Date(noon + 3_600_000)
    });
    expect(usage.project).toEqual([
      {
        limitId: null,
        metric: 'requests',
        amount: 50,
        interval: null,
        mode: 'enforce',
        used: 1,
        windowStart: new Date(Date.UTC(2026, 10, 20)),
        resetsAt: new Date(Date.UTC(2026, 10, 21))
      }
    ]);
  });

  it('gives limits that share a counter the same usage but their own amount', async () => {
    let store = createMemoryLimitStore();
    let limits = withIds([
      { id: 'budget', metric: 'spend_usd', amount: 5, interval: '1mo', mode: 'monitor' },
      { id: 'cap', metric: 'spend_usd', amount: 20, interval: '1mo' }
    ]);
    await store.increment([
      {
        key: `aigw:lim:c:instance:agin_1:spend:1mo:${Date.UTC(2026, 10, 1)}`,
        by: 7_500_000,
        expiresAt: Number.MAX_SAFE_INTEGER
      }
    ]);

    let usage = await readLimitUsage({
      store,
      now: noon,
      project: project([]),
      limits: limits.map(limit => ({
        ...limit,
        scope: 'instance' as const,
        scopeId: 'agin_1'
      }))
    });

    expect(
      [...usage.limits.values()].map(entry => [entry.limitId, entry.amount, entry.used])
    ).toEqual([
      ['budget', 5, 7.5],
      ['cap', 20, 7.5]
    ]);
  });

  it('reads unused limits as zero', async () => {
    let usage = await readLimitUsage({
      store: createMemoryLimitStore(),
      now: noon,
      project: project([]),
      limits: withIds([{ metric: 'tokens', amount: 5, interval: '1d' }]).map(limit => ({
        ...limit,
        scope: 'token' as const,
        scopeId: 'agtk_1'
      }))
    });

    expect([...usage.limits.values()]).toEqual([expect.objectContaining({ used: 0 })]);
  });

  it('reports unknown usage instead of failing when the store is down', async () => {
    let store: LimitStore = {
      ...createMemoryLimitStore(),
      read: async () => {
        throw new Error('redis is down');
      }
    };
    let error = vi.spyOn(console, 'error').mockImplementation(() => {});

    let usage = await readLimitUsage({
      store,
      now: noon,
      project: project([{ metric: 'tokens', amount: 1, intervalSeconds: 60 }]),
      limits: withIds([{ id: 'lim', metric: 'requests', amount: 5, interval: '1m' }]).map(
        limit => ({ ...limit, scope: 'instance' as const, scopeId: 'agin_1' })
      )
    });

    expect(usage.limits.get('lim')!.used).toBeNull();
    expect(usage.project[0]!.used).toBeNull();
    expect(usage.limits.get('lim')!.resetsAt).toEqual(new Date(noon + 60_000));

    error.mockRestore();
  });
});
