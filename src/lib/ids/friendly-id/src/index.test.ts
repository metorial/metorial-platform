import { describe, expect, it } from 'vitest';
import { generateFriendlyId } from './index';

describe('generateFriendlyId', () => {
  it('produces adjective-noun-number ids', () => {
    for (let i = 0; i < 100; i++) {
      expect(generateFriendlyId()).toMatch(/^[a-z]+-[a-z]+-[1-9]$/);
    }
  });

  it('honors maxNumber', () => {
    let numbers = new Set<number>();
    for (let i = 0; i < 500; i++) {
      numbers.add(Number(generateFriendlyId({ maxNumber: 99 }).split('-')[2]));
    }
    expect(Math.max(...numbers)).toBeGreaterThan(9);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(99);
  });
});
