import { describe, expect, it } from 'vitest';
import type { GatewayPricingOverride } from '../catalog/pricing';
import {
  emptyModelPrice,
  getPricingDraftErrors,
  getPricingMode,
  getTakenModels,
  parsePricingOverrideJson,
  toPricingDraft,
  toPricingOverrideBody
} from './pricingOverride';

let savedOverride: GatewayPricingOverride = {
  multiplier: 0.9,
  models: [
    {
      model: 'openai/gpt-5',
      pricing: {
        currency: 'USD',
        text: { input: 1, output: 8, cacheRead: 0.1, cacheWrite: [], reasoning: null },
        image: null,
        audio: null,
        video: null,
        contextTiers: [],
        units: [],
        webSearchPer1K: null,
        conditions: [{ label: 'Batch', modality: 'text', rates: {} }]
      }
    }
  ]
} as unknown as GatewayPricingOverride;

describe('getPricingMode', () => {
  it('detects each mode', () => {
    expect(getPricingMode(null)).toBe('list');
    expect(getPricingMode({ multiplier: null, models: [] })).toBe('list');
    expect(getPricingMode({ multiplier: 0.8, models: [] })).toBe('multiplier');
    expect(getPricingMode(savedOverride)).toBe('models');
  });
});

describe('toPricingDraft', () => {
  it('reads model prices', () => {
    let draft = toPricingDraft(savedOverride);

    expect(draft.mode).toBe('models');
    expect(draft.othersMultiplier).toBe(0.9);
    expect(draft.rows[0]).toMatchObject({
      model: 'openai/gpt-5',
      input: 1,
      cacheRead: 0.1,
      output: 8
    });
  });
});

describe('toPricingOverrideBody', () => {
  it('clears the override for list price', () => {
    expect(
      toPricingOverrideBody({ mode: 'list', multiplier: 2, othersMultiplier: null, rows: [] })
    ).toBeNull();
  });

  it('sends only the multiplier', () => {
    expect(
      toPricingOverrideBody({
        mode: 'multiplier',
        multiplier: 0.85,
        othersMultiplier: 3,
        rows: []
      })
    ).toEqual({ multiplier: 0.85 });
  });

  it('keeps other rates and drops conditions', () => {
    let draft = toPricingDraft(savedOverride);
    draft.rows[0].output = 7;
    draft.othersMultiplier = null;

    expect(toPricingOverrideBody(draft)).toEqual({
      models: [
        {
          model: 'openai/gpt-5',
          pricing: {
            currency: 'USD',
            text: { input: 1, output: 7, cacheRead: 0.1, cacheWrite: [], reasoning: null },
            image: null,
            audio: null,
            video: null,
            contextTiers: [],
            units: [],
            webSearchPer1K: null
          }
        }
      ]
    });
  });
});

describe('getTakenModels', () => {
  it('lists models chosen by other rows', () => {
    let rows = [
      { ...emptyModelPrice(), key: 'a', model: 'x/1' },
      { ...emptyModelPrice(), key: 'b', model: 'x/2' },
      { ...emptyModelPrice(), key: 'c' }
    ];

    expect([...getTakenModels(rows, 'a')]).toEqual(['x/2']);
  });
});

describe('getPricingDraftErrors', () => {
  it('validates the multiplier', () => {
    expect(
      getPricingDraftErrors({
        mode: 'multiplier',
        multiplier: null,
        othersMultiplier: null,
        rows: []
      })
    ).toHaveLength(1);
    expect(
      getPricingDraftErrors({
        mode: 'multiplier',
        multiplier: 101,
        othersMultiplier: null,
        rows: []
      })
    ).toHaveLength(1);
    expect(
      getPricingDraftErrors({
        mode: 'multiplier',
        multiplier: 0.5,
        othersMultiplier: null,
        rows: []
      })
    ).toEqual([]);
  });

  it('validates model rows', () => {
    let row = { ...emptyModelPrice(), model: 'a/b', input: 1 };

    expect(
      getPricingDraftErrors({
        mode: 'models',
        multiplier: null,
        othersMultiplier: null,
        rows: []
      })
    ).toEqual(['Add at least one model price.']);
    expect(
      getPricingDraftErrors({
        mode: 'models',
        multiplier: null,
        othersMultiplier: null,
        rows: [row, { ...row, key: 'x' }, emptyModelPrice()]
      })
    ).toEqual([
      'Choose a model for every price.',
      'Each model can only have one price.',
      'Set an input or output price for every model.'
    ]);
  });
});

describe('parsePricingOverrideJson', () => {
  it('parses and validates JSON', () => {
    expect(parsePricingOverrideJson('null')).toEqual({ override: null });
    expect(parsePricingOverrideJson('{')).toEqual({ error: 'This is not valid JSON.' });
    expect('error' in parsePricingOverrideJson('{"models":{"a/b":{}}}')).toBe(true);
    expect(
      'error' in parsePricingOverrideJson('{"models":[{"model":"a/b","pricing":{}}]}')
    ).toBe(true);
    expect(
      parsePricingOverrideJson(
        '{"models":[{"model":"a/b","pricing":{"currency":"USD"}},{"model":"a/b","pricing":{"currency":"USD"}}]}'
      )
    ).toEqual({ error: 'a/b is listed more than once.' });
    expect(
      parsePricingOverrideJson(
        '{"multiplier":2,"models":[{"model":"a/b","pricing":{"currency":"USD"}}]}'
      )
    ).toEqual({
      override: { multiplier: 2, models: [{ model: 'a/b', pricing: { currency: 'USD' } }] }
    });
  });
});
