import { describe, expect, it } from 'vitest';
import {
  classifyHttpStatus,
  DestinationError,
  parseRetryAfter,
  toDestinationError
} from '../src';

describe('classifyHttpStatus', () => {
  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [400, 'invalid'],
    [404, 'invalid'],
    [413, 'invalid'],
    [408, 'transient'],
    [429, 'rate_limited'],
    [500, 'transient'],
    [503, 'transient']
  ])('maps %i to %s', (status, kind) => {
    expect(classifyHttpStatus(status)).toBe(kind);
  });
});

describe('parseRetryAfter', () => {
  it('parses seconds', () => {
    expect(parseRetryAfter('12')).toBe(12_000);
    expect(parseRetryAfter('0.5')).toBe(500);
  });

  it('parses HTTP dates relative to now', () => {
    let now = Date.parse('2026-08-13T10:00:00Z');

    expect(parseRetryAfter('Thu, 13 Aug 2026 10:01:00 GMT', now)).toBe(60_000);
    expect(parseRetryAfter('Thu, 13 Aug 2026 09:00:00 GMT', now)).toBe(0);
  });

  it('ignores missing or malformed values', () => {
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('soon')).toBeNull();
  });
});

describe('toDestinationError', () => {
  it('treats unknown failures as transient network errors', () => {
    let error = toDestinationError(new Error('ECONNRESET'));

    expect(error.kind).toBe('transient');
    expect(error.details.code).toBe('network_error');
    expect(error.message).toBe('Delivery failed: ECONNRESET');
  });

  it('passes destination errors through', () => {
    let original = new DestinationError('x', 'auth', {
      code: 'http_error',
      httpStatusCode: 401,
      httpStatusText: null,
      providerErrorCode: null,
      responseBody: null
    });

    expect(toDestinationError(original)).toBe(original);
  });
});
