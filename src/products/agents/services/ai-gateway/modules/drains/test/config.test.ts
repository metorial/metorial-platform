import { describe, expect, it } from 'vitest';
import {
  drainSecretHint,
  generateSigningSecret,
  parseDrainConfig,
  parseDrainFilter,
  parseDrainSecret,
  storedDrainConfig
} from '../src/lib/config';

describe('parseDrainConfig', () => {
  it('accepts a valid config per provider', () => {
    expect(parseDrainConfig('webhook', { url: 'https://example.com/hook' })).toEqual({
      url: 'https://example.com/hook'
    });
    expect(
      parseDrainConfig('otlp', { endpoint: 'https://otel.example.com', protocol: 'http/json' })
    ).toMatchObject({ protocol: 'http/json' });
    expect(parseDrainConfig('datadog', { site: 'datadoghq.eu', tags: ['env:prod'] })).toEqual({
      site: 'datadoghq.eu',
      tags: ['env:prod']
    });
    expect(
      parseDrainConfig('s3', { bucket: 'my-logs', region: 'eu-central-1' })
    ).toMatchObject({
      bucket: 'my-logs'
    });
  });

  it('rejects configs that do not match the provider', () => {
    expect(() => parseDrainConfig('webhook', { url: 'not a url' })).toThrow(
      /Invalid Webhook drain config/
    );
    expect(() => parseDrainConfig('otlp', { endpoint: 'https://otel.example.com' })).toThrow(
      /Invalid OpenTelemetry drain config/
    );
    expect(() => parseDrainConfig('datadog', { site: 'datadog.example.com' })).toThrow(
      /Invalid Datadog drain config/
    );
    expect(() => parseDrainConfig('s3', { bucket: 'Bad_Bucket', region: 'eu' })).toThrow(
      /Invalid S3 drain config/
    );
    expect(() => parseDrainConfig('splunk', undefined)).toThrow(/Invalid Splunk drain config/);
  });
});

describe('parseDrainSecret', () => {
  it('never accepts a secret for webhook drains', () => {
    expect(() => parseDrainSecret('webhook', { signingSecret: 'mine' })).toThrow(
      /generate their own signing secret/
    );
  });

  it('validates provider secrets', () => {
    expect(parseDrainSecret('datadog', { apiKey: 'dd-key' })).toEqual({ apiKey: 'dd-key' });
    expect(
      parseDrainSecret('s3', { roleArn: 'arn:aws:iam::123456789012:role/drain' })
    ).toMatchObject({ roleArn: 'arn:aws:iam::123456789012:role/drain' });

    expect(() => parseDrainSecret('datadog', {})).toThrow(/Invalid Datadog drain secret/);
    expect(() => parseDrainSecret('s3', { roleArn: 'not-an-arn' })).toThrow(
      /Invalid S3 drain secret/
    );
    expect(() => parseDrainSecret('otlp', { headers: { 'bad header': 'x' } })).toThrow(
      /invalid header name "bad header"/
    );

    let tooMany = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`X-H${i}`, 'v']));
    expect(() => parseDrainSecret('otlp', { headers: tooMany })).toThrow(/at most 20 headers/);
  });
});

describe('parseDrainFilter', () => {
  it('defaults to an empty filter', () => {
    expect(parseDrainFilter(undefined)).toEqual({});
  });

  it('rejects unknown statuses', () => {
    expect(() => parseDrainFilter({ statuses: ['nope'] })).toThrow(/Invalid drain filter/);
  });
});

describe('storedDrainConfig', () => {
  it('copies OTLP header names, keeping the previous ones when no secret is given', () => {
    let config = { endpoint: 'https://otel.example.com', protocol: 'http/json' };
    let withHeaders = storedDrainConfig({
      provider: 'otlp',
      config,
      secret: { headers: { Authorization: 'Bearer x', 'X-Team': 'y' } }
    });

    expect(withHeaders).toEqual({ ...config, headerNames: ['Authorization', 'X-Team'] });
    expect(
      storedDrainConfig({ provider: 'otlp', config, secret: null, previous: withHeaders })
    ).toEqual(withHeaders);
  });
});

describe('secrets', () => {
  it('generates unique prefixed signing secrets', () => {
    let a = generateSigningSecret();
    let b = generateSigningSecret();

    expect(a).toMatch(/^metorial_aigw_whsec_[0-9A-Za-z]{40,}$/);
    expect(a).not.toBe(b);
  });

  it('hints at secrets without revealing them', () => {
    expect(drainSecretHint({ signingSecret: 'metorial_aigw_whsec_abcdefgh1234' })).toBe(
      '…1234'
    );
    expect(drainSecretHint({ apiKey: 'short' })).toBe('…');
    expect(drainSecretHint({ token: 'splunk-token-9876' })).toBe('…9876');
    expect(drainSecretHint({ roleArn: 'arn:aws:iam::123456789012:role/drain' })).toBe(
      'arn:aws:iam::123456789012:role/drain'
    );
    expect(drainSecretHint({ headers: {} })).toBeNull();
  });
});
