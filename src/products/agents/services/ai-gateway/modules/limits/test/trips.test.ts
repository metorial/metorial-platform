import { describe, expect, it, vi } from 'vitest';
import { createLimitEventRecorder } from '../src/lib/events';
import { createGatewayLimiter } from '../src/lib/limiter';
import { createMemoryLimitStore } from '../src/lib/store';
import { createLimitTripRecorder } from '../src/lib/trips';
import { createClock, principalWith } from './fixtures';

let setup = () => {
  let clock = createClock();
  let store = createMemoryLimitStore({ now: clock.now });
  let record = vi.fn(async () => {});
  let limiter = createGatewayLimiter({
    store,
    events: createLimitEventRecorder({ store, now: clock.now }),
    trips: createLimitTripRecorder({ store, record }),
    now: clock.now
  });

  let acquire = (principal: ReturnType<typeof principalWith>) =>
    limiter.acquire({ principal, dialect: 'openai_chat', estimateInputTokens: () => 10 });

  return { clock, record, limiter, acquire };
};

describe('limit trips', () => {
  it('records the first rejection per rule and window only', async () => {
    let { clock, record, acquire } = setup();
    let principal = principalWith({
      token: [{ metric: 'requests', amount: 1, interval: '1m' }]
    });

    expect((await acquire(principal)).allowed).toBe(true);
    expect((await acquire(principal)).allowed).toBe(false);
    expect((await acquire(principal)).allowed).toBe(false);
    expect(record).toHaveBeenCalledTimes(1);

    clock.advance(60_000);
    expect((await acquire(principal)).allowed).toBe(true);
    expect((await acquire(principal)).allowed).toBe(false);
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('describes the tripped rule in public units', async () => {
    let { record, limiter } = setup();
    let principal = principalWith({
      tokenId: 'agtk_x',
      consumer: [{ metric: 'spend_usd', amount: 0.5, interval: '1d', id: 'lim_spend' }],
      consumerRef: 'csm_x'
    });

    let acquire = () =>
      limiter.acquire({ principal, dialect: 'openai_chat', estimateInputTokens: () => 1 });

    expect((await acquire()).allowed).toBe(true);
    await limiter.settle({
      principal,
      usage: {
        input: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: { total: 0, byTtl: [] } },
        output: { total: 1, text: 1, reasoning: 0 }
      },
      billedCostUsd: 0.6,
      metorialBilled: false
    });
    expect((await acquire()).allowed).toBe(false);

    expect(record).toHaveBeenCalledWith({
      instanceId: 'agin_1',
      payload: expect.objectContaining({
        scope: 'consumer',
        limitIds: ['lim_spend'],
        metric: 'spend_usd',
        amount: 0.5,
        gatewayTokenId: 'agtk_x',
        consumerRef: 'csm_x'
      })
    });
  });

  it('maps plan limits to the plan scope', async () => {
    let { record, acquire } = setup();
    let principal = principalWith({
      platform: [{ metric: 'requests', amount: 1, intervalSeconds: 3600 }]
    });

    await acquire(principal);
    await acquire(principal);

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ scope: 'plan' }) })
    );
  });

  it('never fails the request when recording the trip fails', async () => {
    let clock = createClock();
    let store = createMemoryLimitStore({ now: clock.now });
    let limiter = createGatewayLimiter({
      store,
      trips: createLimitTripRecorder({
        store,
        record: async () => {
          throw new Error('outbox down');
        }
      }),
      now: clock.now
    });
    let principal = principalWith({
      token: [{ metric: 'requests', amount: 1, interval: '1m' }]
    });
    let acquire = () =>
      limiter.acquire({ principal, dialect: 'openai_chat', estimateInputTokens: () => 1 });
    let error = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await acquire()).allowed).toBe(true);
    expect((await acquire()).allowed).toBe(false);
    expect(error).toHaveBeenCalled();
  });
});
