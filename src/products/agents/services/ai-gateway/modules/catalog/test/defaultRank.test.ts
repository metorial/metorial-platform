import { describe, expect, it, vi } from 'vitest';

vi.mock('@lowerdeck/cache', () => ({
  createCachedFunction: () => Object.assign(async () => ({}), { clearAndWait: async () => {} })
}));
vi.mock('@mtsrc/ai-gateway-db', () => ({ db: {} }));
vi.mock('../src/env', () => ({ env: { service: { REDIS_URL: 'redis://test' } } }));

let { computeDefaultRanks, newReleaseBoost } = await import('../src/lib/defaultRank');
let { sortModels } = await import('../src/lib/modelOrder');

let model = (
  slug: string,
  lab: string,
  released: string | null,
  d: { family?: string; kind?: string; status?: 'active' | 'preview' | 'deprecated' } = {}
) => ({
  slug,
  familySlug: d.family ?? null,
  kind: d.kind ?? 'chat',
  status: d.status ?? 'active',
  releaseDate: released ? new Date(released) : null,
  capabilities: {},
  lab: { slug: lab }
});

let catalog = [
  model('anthropic/claude-opus-5', 'anthropic', '2026-10-01', { family: 'opus' }),
  model('anthropic/claude-opus-4', 'anthropic', '2025-05-01', { family: 'opus' }),
  model('anthropic/claude-haiku-3', 'anthropic', '2024-03-01', { family: 'haiku' }),
  model('openai/gpt-6', 'openai', '2026-09-01', { family: 'gpt' }),
  model('openai/gpt-4', 'openai', '2023-03-01', { family: 'gpt' }),
  model('openai/text-embedding-4', 'openai', '2026-09-01', { kind: 'embedding' }),
  model('google/gemini-4', 'google', '2026-08-01', { family: 'gemini' }),
  model('xai/grok-5', 'xai', '2026-08-01', { family: 'grok' }),
  model('zai/glm-6', 'zai', '2026-08-01', { family: 'glm' }),
  model('deepseek/deepseek-v5', 'deepseek', '2026-08-01', { family: 'deepseek' }),
  model('acme/acme-1', 'acme', '2026-11-01', { family: 'acme' }),
  model('openai/gpt-6.2-sol-healthcare', 'openai', '2026-11-20', { family: 'gpt' }),
  model('openai/gpt-6-cyber', 'openai', '2026-09-10', { family: 'gpt' }),
  model('anthropic/legacy', 'anthropic', '2022-01-01', { status: 'deprecated' })
];

let ordered = (models: typeof catalog) => {
  let ranks = computeDefaultRanks(models);

  return [...models].sort((a, b) => ranks.get(b.slug)! - ranks.get(a.slug)!).map(m => m.slug);
};

describe('computeDefaultRanks', () => {
  it('ranks the latest models of big labs first and old, deprecated and non-chat last', () => {
    let order = ordered(catalog);

    expect(order.slice(0, 2).sort()).toEqual(['anthropic/claude-opus-5', 'openai/gpt-6']);
    expect(order.indexOf('google/gemini-4')).toBeLessThan(order.indexOf('zai/glm-6'));
    expect(order.indexOf('xai/grok-5')).toBeLessThan(order.indexOf('deepseek/deepseek-v5'));
    expect(order.indexOf('deepseek/deepseek-v5')).toBeLessThan(order.indexOf('acme/acme-1'));
    expect(order.indexOf('anthropic/claude-opus-5')).toBeLessThan(
      order.indexOf('anthropic/claude-opus-4')
    );
    expect(order.indexOf('openai/gpt-4')).toBeLessThan(order.indexOf('acme/acme-1'));
    expect(order.indexOf('anthropic/legacy')).toBeGreaterThan(
      order.indexOf('anthropic/claude-haiku-3')
    );
    expect(order.indexOf('openai/text-embedding-4')).toBeGreaterThan(
      order.indexOf('openai/gpt-6')
    );
  });

  it('ranks specialised variants below their base models', () => {
    let order = ordered(catalog);

    expect(order.indexOf('openai/gpt-6')).toBeLessThan(
      order.indexOf('openai/gpt-6.2-sol-healthcare')
    );
    expect(order.indexOf('openai/gpt-6')).toBeLessThan(order.indexOf('openai/gpt-6-cyber'));
    expect(order.indexOf('google/gemini-4')).toBeLessThan(order.indexOf('openai/gpt-6-cyber'));
  });

  it('does not penalise a lab for being quiet', () => {
    let quiet = computeDefaultRanks([
      model('zai/glm-6', 'zai', '2024-01-01'),
      model('acme/acme-1', 'acme', '2026-11-01')
    ]);

    expect(quiet.get('zai/glm-6')!).toBeGreaterThan(quiet.get('acme/acme-1')!);
  });
});

describe('newReleaseBoost', () => {
  let now = new Date('2026-12-02T12:00:00Z');
  let withLab = (lab: string, released: string, kind = 'chat') => ({
    kind,
    releaseDate: new Date(released),
    lab: { slug: lab }
  });

  it('boosts fresh chat releases of known labs for five days', () => {
    expect(newReleaseBoost(withLab('anthropic', '2026-12-01'), now)).toBeGreaterThan(0);
    expect(newReleaseBoost(withLab('meta', '2026-11-30'), now)).toBeGreaterThan(0);
    expect(newReleaseBoost(withLab('zai', '2026-11-28'), now)).toBeGreaterThan(0);
    expect(newReleaseBoost(withLab('anthropic', '2026-11-27'), now)).toBe(0);
  });

  it('gives variants only a small boost', () => {
    let base = newReleaseBoost(
      { ...withLab('openai', '2026-12-01'), slug: 'openai/gpt-6.2' },
      now
    );
    let variant = newReleaseBoost(
      { ...withLab('openai', '2026-12-01'), slug: 'openai/gpt-6.2-sol-healthcare' },
      now
    );

    expect(variant).toBeGreaterThan(0);
    expect(variant).toBeLessThan(base / 5);
  });

  it('ignores unknown labs and non-chat models', () => {
    expect(newReleaseBoost(withLab('acme', '2026-12-01'), now)).toBe(0);
    expect(newReleaseBoost(withLab('openai', '2026-12-01', 'embedding'), now)).toBe(0);
  });
});

describe('recommended sort', () => {
  let now = new Date('2026-12-02T12:00:00Z');
  let item = (id: string, lab: string, rank: number, released: string) => ({
    id,
    name: id,
    contextTokens: null,
    releaseDate: new Date(released),
    kind: 'chat',
    defaultRank: rank,
    lab: { slug: lab }
  });

  let models = [
    item('big', 'openai', 1400, '2026-09-01'),
    item('used-small', 'acme', 0, '2024-01-01'),
    item('used-more', 'acme', 0, '2024-01-01'),
    item('fresh', 'meta', 300, '2026-12-01'),
    item('mid', 'google', 800, '2026-08-01')
  ];

  it('puts used models first by requests, then fresh releases, then rank', () => {
    let result = sortModels(models, {
      orderBy: 'recommended',
      order: 'desc',
      prices: {},
      usage: { 'used-small': 3, 'used-more': 40 },
      now
    });

    expect(result.map(m => m.id)).toEqual(['used-more', 'used-small', 'fresh', 'big', 'mid']);
  });
});
