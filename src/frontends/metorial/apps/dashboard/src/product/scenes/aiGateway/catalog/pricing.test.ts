import { describe, expect, it } from 'vitest';
import {
  describePricingOverride,
  getEffectiveTextRates,
  type GatewayPricingOverride
} from './pricing';
import { getRecentRange } from './range';

let rates = (
  input: number | null,
  output: number | null,
  cacheRead: number | null = null
) => ({
  text: { input, output, cacheRead, cacheWrite: [], reasoning: null }
});

let modelPricing = (input: number, output: number, cacheRead: number | null = null) =>
  ({
    currency: 'USD',
    ...rates(input, output, cacheRead),
    image: null,
    audio: null,
    video: null,
    contextTiers: [],
    units: [],
    webSearchPer1K: null,
    conditions: []
  }) as GatewayPricingOverride['models'][number]['pricing'];

let override = (partial: Partial<GatewayPricingOverride>): GatewayPricingOverride => ({
  multiplier: null,
  models: [],
  ...partial
});

describe('getEffectiveTextRates', () => {
  it('uses catalog rates without an override', () => {
    expect(getEffectiveTextRates(rates(3, 15), null, 'anthropic/claude')).toEqual({
      input: 3,
      cacheRead: null,
      output: 15,
      source: 'catalog'
    });
  });

  it('applies the multiplier', () => {
    expect(
      getEffectiveTextRates(rates(3, 15, 0.3), override({ multiplier: 0.85 }), 'a/b')
    ).toEqual({ input: 2.55, cacheRead: 0.255, output: 12.75, source: 'multiplier' });
  });

  it('prefers a model price over the multiplier', () => {
    let result = getEffectiveTextRates(
      rates(3, 15),
      override({
        multiplier: 0.5,
        models: [{ model: 'a/b', pricing: modelPricing(1, 2, 0.1) }]
      }),
      'a/b'
    );

    expect(result).toEqual({ input: 1, cacheRead: 0.1, output: 2, source: 'model' });
    expect(
      getEffectiveTextRates(rates(3, 15), override({ multiplier: 0.5 }), 'a/c').input
    ).toBe(1.5);
  });
});

describe('describePricingOverride', () => {
  it('describes each shape', () => {
    let pricing = modelPricing(1, 2);

    expect(describePricingOverride(null)).toBe('List price');
    expect(describePricingOverride(override({ multiplier: 0.85 }))).toBe('0.85× list price');
    expect(describePricingOverride(override({ models: [{ model: 'a/b', pricing }] }))).toBe(
      '1 model price'
    );
    expect(
      describePricingOverride(
        override({
          multiplier: 0.9,
          models: [
            { model: 'a/b', pricing },
            { model: 'a/c', pricing }
          ]
        })
      )
    ).toBe('2 model prices, others 0.9× list price');
  });
});

describe('getRecentRange', () => {
  it('rounds up to the minute and spans the given days', () => {
    let range = getRecentRange(7, Date.UTC(2026, 0, 8, 12, 0, 30));

    expect(range.to.toISOString()).toBe('2026-01-08T12:01:00.000Z');
    expect(range.from.toISOString()).toBe('2026-01-01T12:01:00.000Z');
  });
});
