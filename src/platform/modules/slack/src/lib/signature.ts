import { createHmac, timingSafeEqual } from 'node:crypto';

let MAX_CLOCK_SKEW_SECONDS = 60 * 5;

export let verifySlackSignature = (d: {
  signingSecret: string;
  timestamp: string | null;
  signature: string | null;
  body: string;
  now?: number;
}) => {
  if (!d.timestamp || !d.signature) return false;

  let timestamp = Number(d.timestamp);
  if (!Number.isFinite(timestamp)) return false;

  let now = d.now ?? Date.now() / 1000;
  if (Math.abs(now - timestamp) > MAX_CLOCK_SKEW_SECONDS) return false;

  let expected = `v0=${createHmac('sha256', d.signingSecret)
    .update(`v0:${d.timestamp}:${d.body}`)
    .digest('hex')}`;

  let expectedBuffer = Buffer.from(expected);
  let actualBuffer = Buffer.from(d.signature);
  if (expectedBuffer.length != actualBuffer.length) return false;

  return timingSafeEqual(expectedBuffer, actualBuffer);
};
