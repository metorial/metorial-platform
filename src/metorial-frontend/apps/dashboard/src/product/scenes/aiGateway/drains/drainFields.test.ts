import { describe, expect, it } from 'vitest';
import {
  drainToFormValues,
  emptyDrainFormValues,
  formatLag,
  type GatewayLogDrain,
  getDrainFormErrors,
  summarizeDrainDestination,
  summarizeDrainFilter,
  toDrainCreateBody,
  toDrainUpdateBody
} from './drainFields';

let emptyFilter: GatewayLogDrain['filter'] = {
  tokenIds: null,
  consumerIds: null,
  models: null,
  virtualModelIds: null,
  ruleIds: null,
  providers: null,
  providerConnectionIds: null,
  connectionOwner: null,
  statuses: null,
  sources: null,
  cacheHit: null,
  guardrail: null
};

let drain = (overrides: Partial<GatewayLogDrain>): GatewayLogDrain => ({
  object: 'ai_gateway.log_drain',
  id: 'ld_1',
  name: 'Drain',
  provider: 'webhook',
  config: {},
  secretHint: null,
  filter: emptyFilter,
  includeContent: false,
  status: 'active',
  statusMessage: null,
  lastDeliveredAt: null,
  lagSeconds: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides
});

let opts = { canReadLogs: true };

describe('drain fields', () => {
  it('builds a webhook create body without a secret', () => {
    let values = {
      ...emptyDrainFormValues('webhook'),
      name: ' Hooks ',
      webhookUrl: 'https://example.com/hook',
      filter: { model: ['gpt-5'] }
    };

    expect(getDrainFormErrors(values, null)).toEqual({});
    expect(toDrainCreateBody(values, opts)).toEqual({
      name: 'Hooks',
      provider: 'webhook',
      config: { url: 'https://example.com/hook' },
      filter: { models: ['gpt-5'] },
      includeContent: false
    });
  });

  it('requires credentials on create but not on edit', () => {
    let values = {
      ...emptyDrainFormValues('datadog'),
      name: 'DD'
    };

    expect(getDrainFormErrors(values, null).datadogApiKey).toBeDefined();
    expect(
      getDrainFormErrors(values, drain({ provider: 'datadog' })).datadogApiKey
    ).toBeUndefined();
  });

  it('keeps otlp headers on edit unless they change', () => {
    let stored = drain({
      provider: 'otlp',
      config: {
        endpoint: 'https://otel.example.com',
        protocol: 'http/json',
        headerNames: ['x-key']
      },
      filter: { ...emptyFilter, connectionOwner: 'customer' }
    });
    let values = drainToFormValues(stored);

    expect(values.otlpHeaders).toEqual([{ name: 'x-key', value: '' }]);
    expect(getDrainFormErrors(values, stored)).toEqual({});
    expect(toDrainUpdateBody(values, stored, opts)).toEqual({
      name: 'Drain',
      config: { endpoint: 'https://otel.example.com', protocol: 'http/json' },
      filter: { connectionOwner: 'customer' }
    });

    let added = {
      ...values,
      otlpHeaders: [...values.otlpHeaders, { name: 'x-team', value: 't' }]
    };
    expect(getDrainFormErrors(added, stored).otlpHeaders).toContain('enter every value again');

    let replaced = {
      ...values,
      otlpHeaders: [
        { name: 'x-key', value: 'k' },
        { name: 'x-team', value: 't' }
      ]
    };
    expect(toDrainUpdateBody(replaced, stored, opts).secret).toEqual({
      headers: { 'x-key': 'k', 'x-team': 't' }
    });
  });

  it('validates s3 settings and picks the credential type', () => {
    let values = {
      ...emptyDrainFormValues('s3'),
      name: 'Bucket',
      s3Bucket: 'My_Bucket',
      s3Region: 'us-east-1',
      s3AuthMode: 'role' as const,
      s3RoleArn: 'arn:aws:iam::123:role/x'
    };

    let errors = getDrainFormErrors(values, null);
    expect(errors.s3Bucket).toBeDefined();
    expect(errors.s3RoleArn).toBeDefined();

    let valid = {
      ...values,
      s3Bucket: 'my-bucket',
      s3Prefix: 'logs/',
      s3RoleArn: 'arn:aws:iam::123456789012:role/drain'
    };
    expect(getDrainFormErrors(valid, null)).toEqual({});
    expect(toDrainCreateBody(valid, opts)).toMatchObject({
      config: { bucket: 'my-bucket', region: 'us-east-1', prefix: 'logs/' },
      secret: { roleArn: 'arn:aws:iam::123456789012:role/drain' }
    });

    expect(
      drainToFormValues(drain({ provider: 's3', secretHint: 'arn:aws:iam::1:role/x' }))
        .s3AuthMode
    ).toBe('role');
  });

  it('summarizes destinations, filters and lag', () => {
    expect(
      summarizeDrainDestination({
        provider: 's3',
        config: { bucket: 'logs', prefix: '/gateway', region: 'eu-west-1' }
      })
    ).toBe('s3://logs/gateway · eu-west-1');
    expect(
      summarizeDrainDestination({
        provider: 'webhook',
        config: { url: 'https://a.example.com/x' }
      })
    ).toBe('a.example.com');

    expect(summarizeDrainFilter(emptyFilter)).toBe('All requests');
    expect(
      summarizeDrainFilter({
        ...emptyFilter,
        models: ['m1'],
        tokenIds: ['a', 'b', 'c'],
        cacheHit: true
      })
    ).toBe('3 tokens · m1 · Cache hits');

    expect(formatLag(null)).toBeNull();
    expect(formatLag(30)).toBe('30s behind');
    expect(formatLag(7200)).toBe('2 hr behind');
  });
});
