import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySlackSignature } from '../src/lib/signature';

let signingSecret = 'test-signing-secret';
let now = 1_800_000_000;

let sign = (body: string, timestamp: number) =>
  `v0=${createHmac('sha256', signingSecret).update(`v0:${timestamp}:${body}`).digest('hex')}`;

describe('verifySlackSignature', () => {
  it('accepts a correctly signed request', () => {
    let body = 'token=abc&team_id=T1';

    expect(
      verifySlackSignature({
        signingSecret,
        timestamp: String(now),
        signature: sign(body, now),
        body,
        now
      })
    ).toBe(true);
  });

  it('rejects a modified body', () => {
    expect(
      verifySlackSignature({
        signingSecret,
        timestamp: String(now),
        signature: sign('original', now),
        body: 'modified',
        now
      })
    ).toBe(false);
  });

  it('rejects requests older than five minutes', () => {
    let timestamp = now - 301;

    expect(
      verifySlackSignature({
        signingSecret,
        timestamp: String(timestamp),
        signature: sign('body', timestamp),
        body: 'body',
        now
      })
    ).toBe(false);
  });

  it('rejects missing or malformed headers', () => {
    expect(
      verifySlackSignature({
        signingSecret,
        timestamp: null,
        signature: 'v0=x',
        body: '',
        now
      })
    ).toBe(false);
    expect(
      verifySlackSignature({
        signingSecret,
        timestamp: 'not-a-number',
        signature: 'v0=x',
        body: '',
        now
      })
    ).toBe(false);
    expect(
      verifySlackSignature({
        signingSecret,
        timestamp: String(now),
        signature: 'v0=short',
        body: '',
        now
      })
    ).toBe(false);
  });
});
