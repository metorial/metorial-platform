import { describe, expect, it } from 'vitest';
import {
  formatContext,
  formatCount,
  formatDurationMs,
  formatLimit,
  formatLimitValue,
  formatPercent,
  formatPricePerMillion,
  formatTokens,
  formatUsd,
  formatUsdWhole
} from './format';

describe('formatUsd', () => {
  it('uses two decimals and thousands separators from a cent up', () => {
    expect(formatUsd(4120.55)).toBe('$4,120.55');
    expect(formatUsd(0.01)).toBe('$0.01');
    expect(formatUsd(12)).toBe('$12.00');
    expect(formatUsd(0)).toBe('$0.00');
  });

  it('uses five decimals below a cent', () => {
    expect(formatUsd(0.004132)).toBe('$0.00413');
    expect(formatUsd(-0.0042)).toBe('-$0.00420');
    expect(formatUsd(0.000001)).toBe('<$0.00001');
  });

  it('shows a dash for missing values', () => {
    expect(formatUsd(null)).toBe('—');
    expect(formatUsd(undefined)).toBe('—');
    expect(formatUsd(NaN)).toBe('—');
  });

  it('drops the cents of whole amounts on request', () => {
    expect(formatUsdWhole(5000)).toBe('$5,000');
    expect(formatUsdWhole(12.5)).toBe('$12.50');
  });
});

describe('formatTokens', () => {
  it('abbreviates thousands, millions and billions', () => {
    expect(formatTokens(950)).toBe('950');
    expect(formatTokens(12_400)).toBe('12.4k');
    expect(formatTokens(1_500)).toBe('1.5k');
    expect(formatTokens(182_000_000)).toBe('182M');
    expect(formatTokens(2_000_000)).toBe('2M');
    expect(formatTokens(3_400_000_000)).toBe('3.4B');
  });

  it('rolls over to the next unit when rounding reaches it', () => {
    expect(formatTokens(999_960)).toBe('1M');
    expect(formatTokens(999.6)).toBe('1k');
  });

  it('formats context windows the same way', () => {
    expect(formatContext(200_000)).toBe('200k');
    expect(formatContext(1_000_000)).toBe('1M');
    expect(formatContext(1_048_576)).toBe('1M');
    expect(formatContext(null)).toBe('—');
  });
});

describe('formatPricePerMillion', () => {
  it('keeps up to four decimals', () => {
    expect(formatPricePerMillion(3)).toBe('$3.00');
    expect(formatPricePerMillion(0.075)).toBe('$0.075');
    expect(formatPricePerMillion(0.0375)).toBe('$0.0375');
    expect(formatPricePerMillion(15, { withUnit: true })).toBe('$15.00 / 1M');
    expect(formatPricePerMillion(null)).toBe('—');
  });
});

describe('formatDurationMs', () => {
  it('switches from milliseconds to seconds', () => {
    expect(formatDurationMs(412)).toBe('412ms');
    expect(formatDurationMs(1840)).toBe('1.84s');
    expect(formatDurationMs(12_340)).toBe('12.3s');
    expect(formatDurationMs(125_000)).toBe('2m 5s');
    expect(formatDurationMs(null)).toBe('—');
  });
});

describe('formatPercent and formatCount', () => {
  it('formats ratios and counts', () => {
    expect(formatPercent(0.82)).toBe('82%');
    expect(formatPercent(0.8234)).toBe('82.3%');
    expect(formatPercent(null)).toBe('—');
    expect(formatCount(12_345)).toBe('12,345');
    expect(formatCount(12_345, { compact: true })).toBe('12K');
  });
});

describe('formatLimit', () => {
  it('names the amount and the interval', () => {
    expect(formatLimit({ metric: 'spend_usd', amount: 5000, interval: '1mo' })).toBe(
      '$5,000 / month'
    );
    expect(formatLimit({ metric: 'requests', amount: 600, interval: '1m' })).toBe(
      '600 requests / minute'
    );
    expect(formatLimit({ metric: 'tokens', amount: 2_000_000, interval: '1d' })).toBe(
      '2M tokens / day'
    );
    expect(formatLimit({ metric: 'requests', amount: 1, interval: '1h' })).toBe(
      '1 request / hour'
    );
  });

  it('formats a used value in the metric unit', () => {
    expect(formatLimitValue('spend_usd', 4120.55)).toBe('$4,120.55');
    expect(formatLimitValue('tokens', 27_100_000)).toBe('27.1M');
    expect(formatLimitValue('requests', 188)).toBe('188');
    expect(formatLimitValue('requests', null)).toBe('—');
  });
});
