import { describe, expect, it } from 'vitest';
import {
  formatSignal,
  groupRouteShifts,
  type ReplayOutput,
  type ReplayResult,
  replayOutcome,
  routeShiftKey,
  summarizeReplay
} from './replayResult';

let decision = (costUsd: number) => ({
  model: 'clef-flash' as const,
  source: 'platform' as const,
  cached: false,
  forced: [],
  latencyMs: 120,
  inputTokens: 300,
  costUsd,
  signals: null,
  error: null
});

let result = (
  id: string,
  original: [string | null, string | null],
  replayed: [string | null, string | null] | null,
  opts: { error?: string; costUsd?: number } = {}
): ReplayResult => ({
  inferenceLogId: id,
  receivedAt: new Date('2026-12-01T10:00:00Z'),
  original: { ruleId: original[0], model: original[1] },
  replayed: replayed
    ? {
        ruleId: replayed[0],
        model: replayed[1],
        trace: [],
        decision: opts.costUsd === undefined ? null : decision(opts.costUsd)
      }
    : null,
  changed: !replayed || original[0] != replayed[0] || original[1] != replayed[1],
  error: opts.error ?? null
});

let output = (results: ReplayResult[]): ReplayOutput => ({
  object: 'ai_gateway.virtual_model.replay',
  results,
  summary: {
    replayed: results.length,
    changed: results.filter(r => r.changed).length,
    decisionCostUsd: 0.0004
  }
});

describe('replayOutcome', () => {
  it('treats errors as failed even though the API marks them changed', () => {
    expect(
      replayOutcome(result('a', ['simple', 'openai/gpt-5-mini'], null, { error: 'boom' }))
    ).toBe('failed');
  });

  it('separates changed and unchanged routes', () => {
    expect(
      replayOutcome(result('a', ['simple', 'openai/gpt-5-mini'], ['complex', 'openai/gpt-5']))
    ).toBe('changed');
    expect(
      replayOutcome(
        result('b', ['simple', 'openai/gpt-5-mini'], ['simple', 'openai/gpt-5-mini'])
      )
    ).toBe('same');
  });
});

describe('summarizeReplay', () => {
  it('counts outcomes and decision calls', () => {
    let summary = summarizeReplay(
      output([
        result('a', ['simple', 'm1'], ['complex', 'm2'], { costUsd: 0.0002 }),
        result('b', ['simple', 'm1'], ['simple', 'm1'], { costUsd: 0 }),
        result('c', ['vision', 'm3'], null, { error: 'unknown field' })
      ])
    );

    expect(summary).toEqual({
      total: 3,
      changed: 1,
      failed: 1,
      same: 1,
      usesDecisionModel: true,
      decisionCalls: 1,
      decisionCostUsd: 0.0004
    });
  });

  it('reports no decision model when no result has a decision', () => {
    let summary = summarizeReplay(output([result('a', ['simple', 'm1'], ['simple', 'm1'])]));
    expect(summary.usesDecisionModel).toBe(false);
  });
});

describe('groupRouteShifts', () => {
  it('groups changed requests by original and replayed route, largest first', () => {
    let shifts = groupRouteShifts([
      result('a', [null, 'haiku'], ['simple', 'mini']),
      result('b', ['simple', 'sonnet'], ['complex', 'opus']),
      result('c', ['simple', 'sonnet'], ['complex', 'opus']),
      result('d', ['simple', 'mini'], ['simple', 'mini']),
      result('e', ['vision', 'flash'], null, { error: 'boom' })
    ]);

    expect(shifts.map(shift => [shift.from, shift.to, shift.count])).toEqual([
      [{ ruleId: 'simple', model: 'sonnet' }, { ruleId: 'complex', model: 'opus' }, 2],
      [{ ruleId: null, model: 'haiku' }, { ruleId: 'simple', model: 'mini' }, 1]
    ]);
  });

  it('keys shifts the same way rows are keyed', () => {
    let row = result('a', ['simple', 'sonnet'], ['complex', 'opus']);
    expect(groupRouteShifts([row])[0]?.key).toBe(routeShiftKey(row));
  });
});

describe('formatSignal', () => {
  it('formats each signal type', () => {
    expect(formatSignal('vision', { type: 'boolean', value: true, probability: 0.914 })).toBe(
      'vision = true (91%)'
    );
    expect(
      formatSignal('complexity', {
        type: 'choice',
        choice: 'expert',
        probability: 0.8,
        confidence: 0.71,
        probabilities: {}
      })
    ).toBe('complexity = expert (71%)');
    expect(
      formatSignal('risk', {
        type: 'score',
        score: 3,
        level: 2,
        probability: 0.6,
        confidence: 0.55,
        probabilities: []
      })
    ).toBe('risk = 3 (55%)');
  });
});
