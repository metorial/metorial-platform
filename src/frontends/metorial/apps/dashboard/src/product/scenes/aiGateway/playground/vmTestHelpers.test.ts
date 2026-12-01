import { describe, expect, it } from 'vitest';
import {
  describeSignalValue,
  findRouteTarget,
  getSignalChoices,
  signalConfidence,
  toForcedSignals
} from './vmTestHelpers';

let definition = {
  decision: { model: 'clef-flash' as const },
  signals: {
    complexity: {
      type: 'choice' as const,
      instructions: 'How hard',
      options: { easy: 'Easy', hard: 'Hard' }
    },
    coding: { type: 'boolean' as const, instructions: 'Is it code' },
    urgency: { type: 'score' as const, instructions: 'How urgent', levels: ['low', 'high'] }
  },
  rules: [
    {
      id: 'hard',
      when: "signals.complexity == 'hard'",
      models: [{ model: 'anthropic/claude-opus-4.5' }]
    }
  ],
  default: {
    models: [
      { model: 'openai/gpt-5-mini', weight: 3 },
      { model: 'google/gemini-2.5-flash', weight: 1 }
    ]
  }
};

describe('toForcedSignals', () => {
  it('maps selections by signal type and skips undecided ones', () => {
    expect(
      toForcedSignals(definition.signals, {
        complexity: 'hard',
        coding: 'false',
        urgency: 'high',
        unknown: 'x'
      })
    ).toEqual({
      complexity: { type: 'choice', choice: 'hard' },
      coding: { type: 'boolean', value: false },
      urgency: { type: 'score', level: 'high' }
    });
    expect(toForcedSignals(definition.signals, { complexity: '' })).toBeUndefined();
  });
});

describe('getSignalChoices', () => {
  it('lists the values a signal can take', () => {
    expect(getSignalChoices(definition.signals.complexity)).toEqual(['easy', 'hard']);
    expect(getSignalChoices(definition.signals.coding)).toEqual(['true', 'false']);
    expect(getSignalChoices(definition.signals.urgency)).toEqual(['low', 'high']);
  });
});

describe('findRouteTarget', () => {
  it('finds the matched rule or the default', () => {
    expect(findRouteTarget(definition, 'hard')?.models).toHaveLength(1);
    expect(findRouteTarget(definition, null)?.models).toHaveLength(2);
    expect(findRouteTarget(definition, 'missing')).toBeNull();
  });
});

describe('describeSignalValue', () => {
  it('names score levels and reads confidence', () => {
    let score = {
      type: 'score' as const,
      score: 0.8,
      level: 1,
      probability: 0.8,
      confidence: 0.7,
      probabilities: [0.2, 0.8]
    };

    expect(describeSignalValue(score, definition.signals.urgency)).toBe('high');
    expect(describeSignalValue(score)).toBe('1');
    expect(signalConfidence(score)).toBe(0.7);
    expect(
      describeSignalValue(
        { type: 'boolean', value: true, probability: 0.9 },
        definition.signals.coding
      )
    ).toBe('true');
  });
});
