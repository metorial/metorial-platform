import type { VirtualModelDefinition } from '@mtsrc/ai-gateway-spec';
import { describe, expect, it } from 'vitest';
import { coversAllSignals, resolveForcedSignals } from '../src/lib/forcedSignals';

let definition: VirtualModelDefinition = {
  decision: { model: 'clef-flash' },
  signals: {
    complexity: {
      type: 'score',
      instructions: 'How hard is the request?',
      levels: ['Trivial: one-liners', 'Moderate', 'Hard']
    },
    task: {
      type: 'choice',
      instructions: 'What kind of task?',
      options: { coding: 'Writing code', chat: 'Small talk' }
    },
    sensitive: { type: 'boolean', instructions: 'Does it contain personal data?' }
  },
  rules: [],
  default: { models: [{ model: 'openai/gpt-5.5' }] }
};

describe('resolveForcedSignals', () => {
  it('returns null when nothing is forced', () => {
    expect(resolveForcedSignals({ definition, forced: undefined })).toBeNull();
    expect(resolveForcedSignals({ definition, forced: {} })).toBeNull();
  });

  it('turns forced values into certain signal values', () => {
    let values = resolveForcedSignals({
      definition,
      forced: {
        task: { type: 'choice', choice: 'coding' },
        sensitive: { type: 'boolean', value: true }
      }
    });

    expect(values).toEqual({
      task: {
        type: 'choice',
        choice: 'coding',
        probability: 1,
        confidence: 1,
        probabilities: { coding: 1, chat: 0 }
      },
      sensitive: { type: 'boolean', value: true, probability: 1 }
    });
  });

  it('matches score levels by index, full text or the name before the colon', () => {
    for (let level of [0, 'Trivial', 'trivial: one-liners']) {
      let values = resolveForcedSignals({
        definition,
        forced: { complexity: { type: 'score', level } }
      });

      expect(values?.complexity).toMatchObject({ type: 'score', level: 0, score: 0 });
    }
  });

  it('lists every problem in one error', () => {
    let error: any;
    try {
      resolveForcedSignals({
        definition,
        forced: {
          missing: { type: 'boolean', value: true },
          task: { type: 'choice', choice: 'poetry' },
          sensitive: { type: 'choice', choice: 'yes' },
          complexity: { type: 'score', level: 7 }
        }
      });
    } catch (e) {
      error = e;
    }

    let message = error?.data?.message ?? error?.message;
    expect(error?.data?.code ?? error?.code).toBe('invalid_forced_signals');
    expect(message).toContain('no signal "missing"');
    expect(message).toContain('no option "poetry"');
    expect(message).toContain('is a boolean signal');
    expect(message).toContain('no level "7"');
  });
});

describe('coversAllSignals', () => {
  it('is true only when every signal has a value', () => {
    let partial = resolveForcedSignals({
      definition,
      forced: { sensitive: { type: 'boolean', value: false } }
    })!;
    let full = resolveForcedSignals({
      definition,
      forced: {
        sensitive: { type: 'boolean', value: false },
        task: { type: 'choice', choice: 'chat' },
        complexity: { type: 'score', level: 2 }
      }
    })!;

    expect(coversAllSignals({ definition, values: partial })).toBe(false);
    expect(coversAllSignals({ definition, values: full })).toBe(true);
  });
});
