import { describe, expect, it, vi } from 'vitest';

vi.mock('@lowerdeck/cache', () => ({
  createCachedFunction: () => Object.assign(async () => ({}), { clearAndWait: async () => {} })
}));
vi.mock('@mtsrc/ai-gateway-db', () => ({ db: {} }));
vi.mock('../src/env', () => ({ env: { service: { REDIS_URL: 'redis://test' } } }));

let { cheapestPrice, pageOfIds, sortModels, textPriceSummary } =
  await import('../src/lib/modelOrder');

let model = (id: string, d: { name?: string; context?: number; released?: string } = {}) => ({
  id,
  name: d.name ?? id,
  contextTokens: d.context ?? null,
  releaseDate: d.released ? new Date(d.released) : null
});

let ids = (models: { id: string }[]) => models.map(entry => entry.id);

describe('sortModels', () => {
  let models = [
    model('m3', { name: 'beta', context: 128_000, released: '2025-01-01' }),
    model('m1', { name: 'Alpha', context: 1_000_000 }),
    model('m2', { name: 'gamma', released: '2026-06-01' }),
    model('m4', { name: 'alpha', context: 128_000, released: '2024-01-01' })
  ];

  it('sorts by name ignoring case, with ties by id', () => {
    expect(ids(sortModels(models, { orderBy: 'name', order: 'asc', prices: {} }))).toEqual([
      'm1',
      'm4',
      'm3',
      'm2'
    ]);
  });

  it('puts models without a value last in either direction', () => {
    expect(ids(sortModels(models, { orderBy: 'context', order: 'desc', prices: {} }))).toEqual(
      ['m1', 'm3', 'm4', 'm2']
    );
    expect(ids(sortModels(models, { orderBy: 'context', order: 'asc', prices: {} }))).toEqual([
      'm3',
      'm4',
      'm1',
      'm2'
    ]);
    expect(
      ids(sortModels(models, { orderBy: 'released', order: 'desc', prices: {} }))
    ).toEqual(['m2', 'm3', 'm4', 'm1']);
  });

  it('sorts by the cheapest price', () => {
    let prices = {
      m1: { input: 3, output: 15, provider: 'anthropic' },
      m2: { input: 0.1, output: null, provider: 'openai' },
      m3: { input: null, output: 1, provider: 'openai' }
    };

    expect(ids(sortModels(models, { orderBy: 'input_price', order: 'asc', prices }))).toEqual([
      'm2',
      'm1',
      'm3',
      'm4'
    ]);
    expect(
      ids(sortModels(models, { orderBy: 'output_price', order: 'desc', prices }))
    ).toEqual(['m1', 'm3', 'm2', 'm4']);
  });
});

describe('pageOfIds', () => {
  let all = ['a', 'b', 'c', 'd', 'e'];

  it('pages forward from the start and after a cursor', () => {
    expect(pageOfIds(all, { limit: 2, direction: 'forward', order: 'asc' })).toEqual({
      ids: ['a', 'b'],
      nextCursor: 'b',
      prevCursor: undefined
    });
    expect(
      pageOfIds(all, { limit: 2, direction: 'forward', order: 'asc', cursor: 'd' })
    ).toEqual({ ids: ['e'], nextCursor: undefined, prevCursor: 'e' });
  });

  it('pages backward before a cursor', () => {
    expect(
      pageOfIds(all, { limit: 2, direction: 'backward', order: 'asc', cursor: 'e' })
    ).toEqual({ ids: ['c', 'd'], nextCursor: 'd', prevCursor: 'c' });
    expect(
      pageOfIds(all, { limit: 2, direction: 'backward', order: 'asc', cursor: 'b' })
    ).toEqual({ ids: ['a'], nextCursor: 'a', prevCursor: undefined });
  });
});

describe('cheapestPrice', () => {
  it('picks one route by input price, then output price, then provider', () => {
    expect(
      cheapestPrice([
        { input: 3, output: 15, provider: 'bedrock' },
        null,
        { input: 3, output: 12, provider: 'vertex' },
        { input: 3, output: 12, provider: 'anthropic' },
        { input: null, output: 1, provider: 'cheap-output' }
      ])
    ).toEqual({ input: 3, output: 12, provider: 'anthropic' });
  });

  it('returns null without any price', () => {
    expect(cheapestPrice([null, null])).toBeNull();
  });
});

describe('textPriceSummary', () => {
  it('summarizes the text rates of an offering', () => {
    expect(textPriceSummary({ text: { input: 1, output: 2 } }, 'openai')).toEqual({
      input: 1,
      output: 2,
      provider: 'openai'
    });
  });

  it('has no summary without text rates', () => {
    expect(textPriceSummary(null, 'openai')).toBeNull();
    expect(textPriceSummary({ text: null }, 'openai')).toBeNull();
    expect(textPriceSummary({ text: { input: null, output: null } }, 'openai')).toBeNull();
  });
});
