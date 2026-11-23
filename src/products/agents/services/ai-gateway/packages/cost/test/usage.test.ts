import { describe, expect, it } from 'vitest';
import { cacheWritesFromRaw, normalizeUsage } from '../src';

let reported = (d: {
  input?: Partial<Record<'total' | 'noCache' | 'cacheRead' | 'cacheWrite', number>>;
  output?: Partial<Record<'total' | 'text' | 'reasoning', number>>;
  raw?: unknown;
}) => ({
  inputTokens: {
    total: d.input?.total,
    noCache: d.input?.noCache,
    cacheRead: d.input?.cacheRead,
    cacheWrite: d.input?.cacheWrite
  },
  outputTokens: {
    total: d.output?.total,
    text: d.output?.text,
    reasoning: d.output?.reasoning
  },
  raw: d.raw
});

// Raw usage as `@ai-sdk/anthropic` and `@ai-sdk/openai` pass it through from the provider.
let anthropicRaw = {
  input_tokens: 12,
  cache_creation_input_tokens: 3000,
  cache_read_input_tokens: 0,
  cache_creation: { ephemeral_5m_input_tokens: 1000, ephemeral_1h_input_tokens: 2000 },
  output_tokens: 40
};

let openaiResponsesRaw = {
  input_tokens: 5000,
  input_tokens_details: {
    cached_tokens: 0,
    cache_write_tokens: 4000,
    cache_write_tokens_details: { ttl_30m_tokens: 1500, ttl_12h_tokens: 2500 }
  },
  output_tokens: 20
};

describe('normalizeUsage', () => {
  it('derives uncached input from the total when only cache counts are reported', () => {
    let usage = normalizeUsage(
      reported({ input: { total: 1000, cacheRead: 600, cacheWrite: 100 } })
    );

    expect(usage.input).toEqual({
      total: 1000,
      noCache: 300,
      cacheRead: 600,
      cacheWrite: { total: 100, byTtl: [{ ttl: null, tokens: 100 }] }
    });
  });

  it('rebuilds the input total from the split when the provider reports one', () => {
    let usage = normalizeUsage(
      reported({ input: { noCache: 50, cacheRead: 200, cacheWrite: 25 } })
    );

    expect(usage.input.total).toBe(275);
  });

  it('prefers the reported split over a total that disagrees with it', () => {
    let usage = normalizeUsage(reported({ input: { total: 10, noCache: 40, cacheRead: 60 } }));

    expect(usage.input).toEqual({
      total: 100,
      noCache: 40,
      cacheRead: 60,
      cacheWrite: { total: 0, byTtl: [] }
    });
  });

  it('splits Anthropic cache writes by lifetime from the raw usage', () => {
    let usage = normalizeUsage(
      reported({
        input: { total: 3012, noCache: 12, cacheRead: 0, cacheWrite: 3000 },
        raw: anthropicRaw
      })
    );

    expect(usage.input.cacheWrite).toEqual({
      total: 3000,
      byTtl: [
        { ttl: '5m', tokens: 1000 },
        { ttl: '1h', tokens: 2000 }
      ]
    });
  });

  it('splits OpenAI Responses cache writes by lifetime from the raw usage', () => {
    let usage = normalizeUsage(
      reported({
        input: { total: 5000, cacheRead: 0, cacheWrite: 4000 },
        raw: openaiResponsesRaw
      })
    );

    expect(usage.input.cacheWrite.byTtl).toEqual([
      { ttl: '30m', tokens: 1500 },
      { ttl: '12h', tokens: 2500 }
    ]);
  });

  it('separates reasoning from text output', () => {
    let usage = normalizeUsage(reported({ output: { total: 500, reasoning: 320 } }));

    expect(usage.output).toEqual({ total: 500, text: 180, reasoning: 320 });
  });

  it('treats missing, negative and non-finite counts as zero', () => {
    let usage = normalizeUsage(
      reported({ input: { total: Number.NaN, cacheRead: -5 }, output: { total: Infinity } })
    );

    expect(usage).toEqual({
      input: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: { total: 0, byTtl: [] } },
      output: { total: 0, text: 0, reasoning: 0 }
    });
  });

  it('never yields negative uncached input when cache counts exceed the total', () => {
    let usage = normalizeUsage(reported({ input: { total: 100, cacheRead: 150 } }));

    expect(usage.input.noCache).toBe(0);
    expect(usage.input.total).toBe(150);
  });
});

describe('cacheWritesFromRaw', () => {
  it('keeps unattributed tokens in a lifetime-less entry', () => {
    expect(
      cacheWritesFromRaw({ cache_creation: { ephemeral_5m_input_tokens: 400 } }, 1000)
    ).toEqual([
      { ttl: '5m', tokens: 400 },
      { ttl: null, tokens: 600 }
    ]);
  });

  it('never attributes more tokens than the reported total', () => {
    expect(cacheWritesFromRaw(anthropicRaw, 1500)).toEqual([
      { ttl: '5m', tokens: 1000 },
      { ttl: '1h', tokens: 500 }
    ]);
  });

  it('reports everything without a lifetime when the raw usage has no split', () => {
    expect(cacheWritesFromRaw({ prompt_tokens: 10 }, 200)).toEqual([
      { ttl: null, tokens: 200 }
    ]);
    expect(cacheWritesFromRaw(undefined, 0)).toEqual([]);
  });
});
