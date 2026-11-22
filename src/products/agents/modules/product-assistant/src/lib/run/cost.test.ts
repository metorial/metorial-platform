import { describe, expect, it } from 'vitest';
import { addCosts, calculateCost } from './cost';

let model = { inputCostPerMillionTokens: 3, outputCostPerMillionTokens: 15 };
let usage = { inputTokens: 1_000_000, outputTokens: 100_000, totalTokens: 1_100_000 };

describe('calculateCost', () => {
  it('estimates from the model rates without a gateway cost', () => {
    expect(calculateCost(usage, model)).toMatchObject({
      inputCost: 3,
      outputCost: 1.5,
      totalCost: 4.5,
      source: 'estimate'
    });
  });

  it('uses the gateway cost as the total and splits it by the estimated shares', () => {
    let cost = calculateCost(usage, model, 3);

    expect(cost.totalCost).toBe(3);
    expect(cost.inputCost + cost.outputCost).toBeCloseTo(3);
    expect(cost.inputCost).toBeCloseTo(2);
    expect(cost.source).toBe('gateway');
  });

  it('keeps a zero gateway cost', () => {
    expect(calculateCost(usage, model, 0)).toMatchObject({ totalCost: 0, source: 'gateway' });
  });

  it('splits by tokens when the model has no rates', () => {
    let cost = calculateCost(
      { inputTokens: 300, outputTokens: 100, totalTokens: 400 },
      { inputCostPerMillionTokens: 0, outputCostPerMillionTokens: 0 },
      4
    );

    expect(cost.inputCost).toBeCloseTo(3);
    expect(cost.outputCost).toBeCloseTo(1);
  });
});

describe('addCosts', () => {
  it('sums every field and keeps the latest source', () => {
    let first = calculateCost(usage, model);
    let second = calculateCost(usage, model, 1);

    expect(addCosts(first, second)).toMatchObject({
      inputTokens: 2_000_000,
      outputTokens: 200_000,
      totalCost: 5.5,
      source: 'gateway'
    });
  });
});
