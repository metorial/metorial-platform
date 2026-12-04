import { describe, expect, it } from 'vitest';
import { isCompanyEmailDomain, isFreeEmailDomain } from './free';

describe('isFreeEmailDomain', () => {
  it('recognizes popular providers regardless of case', () => {
    expect(isFreeEmailDomain('gmail.com')).toBe(true);
    expect(isFreeEmailDomain('GMail.com.')).toBe(true);
    expect(isFreeEmailDomain('metorial.com')).toBe(false);
  });
});

describe('isCompanyEmailDomain', () => {
  it('accepts company domains and rejects free providers and bare labels', () => {
    expect(isCompanyEmailDomain('metorial.com')).toBe(true);
    expect(isCompanyEmailDomain('outlook.com')).toBe(false);
    expect(isCompanyEmailDomain('localhost')).toBe(false);
  });
});
