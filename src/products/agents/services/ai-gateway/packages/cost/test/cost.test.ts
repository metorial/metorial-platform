import type {
  CacheWriteTokens,
  GatewayUsage,
  Pricing,
  PromptCachePricing
} from '@mtsrc/ai-gateway-spec';
import { describe, expect, it } from 'vitest';
import { computeCost } from '../src';

let anthropicCaching: PromptCachePricing = {
  defaultWriteTtl: '5m',
  readMultiplier: 0.1,
  writeMultipliers: { '5m': 1.25, '1h': 2 }
};

let pricing = (overrides: Partial<Pricing> = {}): Pricing => ({
  currency: 'USD',
  text: {
    input: 3,
    output: 15,
    cacheRead: 0.3,
    cacheWrite: [
      { ttl: '5m', price: 3.75 },
      { ttl: '1h', price: 6 }
    ],
    reasoning: null
  },
  image: null,
  audio: null,
  video: null,
  contextTiers: [],
  units: [],
  webSearchPer1k: null,
  ...overrides
});

let usage = (d: {
  noCache?: number;
  cacheRead?: number;
  cacheWrites?: CacheWriteTokens[];
  text?: number;
  reasoning?: number;
}): GatewayUsage => {
  let noCache = d.noCache ?? 0;
  let cacheRead = d.cacheRead ?? 0;
  let byTtl = d.cacheWrites ?? [];
  let cacheWrite = byTtl.reduce((sum, entry) => sum + entry.tokens, 0);
  let text = d.text ?? 0;
  let reasoning = d.reasoning ?? 0;

  return {
    input: {
      total: noCache + cacheRead + cacheWrite,
      noCache,
      cacheRead,
      cacheWrite: { total: cacheWrite, byTtl }
    },
    output: { total: text + reasoning, text, reasoning }
  };
};

describe('computeCost', () => {
  it('prices each component per million tokens', () => {
    let cost = computeCost({
      pricing: pricing(),
      usage: usage({ noCache: 1_000_000, cacheRead: 1_000_000, text: 1_000_000 })
    });

    expect(cost.priced).toBe(true);
    expect(cost.components.input).toBeCloseTo(3);
    expect(cost.components.cacheRead).toBeCloseTo(0.3);
    expect(cost.components.output).toBeCloseTo(15);
    expect(cost.totalUsd).toBeCloseTo(18.3);
  });

  it('bills reasoning at the output rate when no reasoning rate is published', () => {
    let cost = computeCost({ pricing: pricing(), usage: usage({ reasoning: 2_000_000 }) });

    expect(cost.components.reasoning).toBeCloseTo(30);
  });

  it('uses the dedicated reasoning rate when one exists', () => {
    let base = pricing();
    let cost = computeCost({
      pricing: pricing({ text: { ...base.text!, reasoning: 10 } }),
      usage: usage({ reasoning: 1_000_000 })
    });

    expect(cost.components.reasoning).toBeCloseTo(10);
  });

  it('prices mixed Anthropic cache writes per lifetime', () => {
    let cost = computeCost({
      pricing: pricing(),
      usage: usage({
        cacheWrites: [
          { ttl: '5m', tokens: 1_000_000 },
          { ttl: '1h', tokens: 1_000_000 }
        ]
      }),
      promptCaching: anthropicCaching
    });

    expect(cost.priced).toBe(true);
    expect(cost.components.cacheWrite).toBeCloseTo(3.75 + 6);
  });

  it('prices OpenAI 30m and 12h writes at their own rates', () => {
    let base = pricing();
    let cost = computeCost({
      pricing: pricing({
        text: {
          ...base.text!,
          cacheWrite: [
            { ttl: '30m', price: 1 },
            { ttl: '12h', price: 4 }
          ]
        }
      }),
      usage: usage({
        cacheWrites: [
          { ttl: '30m', tokens: 1_000_000 },
          { ttl: '12h', tokens: 1_000_000 }
        ]
      }),
      promptCaching: { defaultWriteTtl: '30m' }
    });

    expect(cost.components.cacheWrite).toBeCloseTo(5);
  });

  it('prices writes without a reported lifetime at the provider default', () => {
    let cost = computeCost({
      pricing: pricing(),
      usage: usage({ cacheWrites: [{ ttl: null, tokens: 1_000_000 }] }),
      promptCaching: anthropicCaching
    });

    expect(cost.components.cacheWrite).toBeCloseTo(3.75);
  });

  it('applies a lone catalog write rate to writes nobody knows the lifetime of', () => {
    let base = pricing();
    let cost = computeCost({
      pricing: pricing({ text: { ...base.text!, cacheWrite: [{ ttl: '5m', price: 2 }] } }),
      usage: usage({ cacheWrites: [{ ttl: null, tokens: 1_000_000 }] })
    });

    expect(cost.components.cacheWrite).toBeCloseTo(2);
  });

  it('falls back to the provider multipliers when the catalog has no cache rates', () => {
    let base = pricing();
    let cost = computeCost({
      pricing: pricing({ text: { ...base.text!, cacheRead: null, cacheWrite: [] } }),
      usage: usage({
        cacheRead: 1_000_000,
        cacheWrites: [
          { ttl: '5m', tokens: 1_000_000 },
          { ttl: '1h', tokens: 1_000_000 }
        ]
      }),
      promptCaching: anthropicCaching
    });

    expect(cost.priced).toBe(true);
    expect(cost.components.cacheRead).toBeCloseTo(0.3);
    expect(cost.components.cacheWrite).toBeCloseTo(3.75 + 6);
  });

  it('leaves cache tokens unpriced instead of billing them at the input rate', () => {
    let base = pricing();
    let cost = computeCost({
      pricing: pricing({ text: { ...base.text!, cacheRead: null, cacheWrite: [] } }),
      usage: usage({
        noCache: 1_000_000,
        cacheRead: 1_000_000,
        cacheWrites: [{ ttl: '5m', tokens: 1_000_000 }]
      })
    });

    expect(cost.priced).toBe(false);
    expect(cost.unpricedComponents).toEqual(['cacheRead', 'cacheWrite']);
    expect(cost.components.input).toBeCloseTo(3);
    expect(cost.components.cacheRead).toBe(0);
    expect(cost.components.cacheWrite).toBe(0);
  });

  it('applies the highest context tier the input reaches', () => {
    let cost = computeCost({
      pricing: pricing({
        contextTiers: [
          { minInputTokens: 200_000, input: 6, output: 22.5, cacheRead: 0.6, cacheWrite: [] },
          { minInputTokens: 1_000_000, input: 9, output: 30, cacheRead: 0.9, cacheWrite: [] }
        ]
      }),
      usage: usage({ noCache: 300_000, text: 1_000_000 })
    });

    expect(cost.components.input).toBeCloseTo(1.8);
    expect(cost.components.output).toBeCloseTo(22.5);
  });

  it('prices cache writes at the context tier rate', () => {
    let cost = computeCost({
      pricing: pricing({
        contextTiers: [
          {
            minInputTokens: 200_000,
            input: 6,
            output: 22.5,
            cacheRead: 0.6,
            cacheWrite: [
              { ttl: '5m', price: 7.5 },
              { ttl: '1h', price: 12 }
            ]
          }
        ]
      }),
      usage: usage({
        noCache: 100_000,
        cacheWrites: [
          { ttl: '5m', tokens: 100_000 },
          { ttl: '1h', tokens: 100_000 }
        ]
      }),
      promptCaching: anthropicCaching
    });

    expect(cost.components.cacheWrite).toBeCloseTo(0.75 + 1.2);
  });

  it('is unpriced when a component with tokens has no rate', () => {
    let base = pricing();
    let cost = computeCost({
      pricing: pricing({ text: { ...base.text!, output: null } }),
      usage: usage({ noCache: 1000, text: 1000 })
    });

    expect(cost.priced).toBe(false);
    expect(cost.unpricedComponents).toEqual(['output']);
  });

  it('stays priced when the unknown rate belongs to a component without tokens', () => {
    let base = pricing();
    let cost = computeCost({
      pricing: pricing({ text: { ...base.text!, output: null } }),
      usage: usage({ noCache: 1000 })
    });

    expect(cost.priced).toBe(true);
    expect(cost.unpricedComponents).toBeUndefined();
  });

  it('is unpriced without pricing or text rates', () => {
    expect(computeCost({ pricing: null, usage: usage({ noCache: 1 }) }).priced).toBe(false);
    expect(computeCost({ pricing: pricing({ text: null }), usage: usage({}) }).priced).toBe(
      false
    );
  });
});
