import { describe, expect, it } from 'vitest';
import {
  destinations,
  destinationSecretValues,
  sanitizeDestinationConfig,
  validateDestinationConfig
} from '../src';

describe('destination registry', () => {
  it('registers every supported provider', () => {
    expect(Object.keys(destinations)).toEqual(['datadog', 'splunk']);
  });

  it('validates and sanitizes Datadog configuration', () => {
    let config = validateDestinationConfig('datadog', { apiKey: 'dd', site: 'datadoghq.eu' });

    expect(config).toEqual({ apiKey: 'dd', site: 'datadoghq.eu' });
    expect(sanitizeDestinationConfig('datadog', config)).toEqual({ site: 'datadoghq.eu' });
    expect(destinationSecretValues('datadog', config)).toEqual(['dd']);
  });

  it('validates and sanitizes Splunk configuration', () => {
    let config = validateDestinationConfig('splunk', {
      endpoint: 'https://http-inputs.acme.splunkcloud.com/services/collector',
      token: 'tok',
      index: 'audit'
    });

    expect(sanitizeDestinationConfig('splunk', config)).toEqual({
      endpoint: 'https://http-inputs.acme.splunkcloud.com/services/collector',
      index: 'audit'
    });
    expect(destinationSecretValues('splunk', config)).toEqual(['tok']);
  });

  it('rejects malformed configuration', () => {
    expect(() =>
      validateDestinationConfig('datadog', { apiKey: 'x', site: 'datadoghq.com@evil.example' })
    ).toThrow();
    expect(() =>
      validateDestinationConfig('datadog', { apiKey: '', site: 'datadoghq.com' })
    ).toThrow();
    expect(() =>
      validateDestinationConfig('splunk', { endpoint: 'not-a-url', token: 'x' })
    ).toThrow();
    expect(() =>
      validateDestinationConfig('splunk', {
        endpoint: 'http://acme.splunkcloud.com',
        token: 'x'
      })
    ).toThrow();
    expect(() =>
      validateDestinationConfig('splunk', {
        endpoint: 'https://user:pass@acme.splunkcloud.com',
        token: 'x'
      })
    ).toThrow();
    expect(() =>
      validateDestinationConfig('splunk', {
        endpoint: 'https://splunk.evil.example',
        token: 'x'
      })
    ).toThrow();
  });

  it('accepts Datadog sites without hard-coding regions', () => {
    expect(() =>
      validateDestinationConfig('datadog', { apiKey: 'x', site: 'future.datadoghq.com' })
    ).not.toThrow();
    expect(() =>
      validateDestinationConfig('datadog', { apiKey: 'x', site: 'future.ddog-gov.com' })
    ).not.toThrow();
  });
});
