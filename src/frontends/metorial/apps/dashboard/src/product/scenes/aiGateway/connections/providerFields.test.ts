import { describe, expect, it } from 'vitest';
import {
  getInitialFieldValues,
  getProviderFieldErrors,
  getProviderFields,
  toConnectionCredentials
} from './providerFields';

describe('getProviderFields', () => {
  it('asks every provider for an API key', () => {
    let fields = getProviderFields('openai');

    expect(fields.map(field => field.key)).toEqual(['apiKey']);
    expect(fields[0].description).toBe('Starts with sk-');
  });

  it('asks Azure for its resource name first', () => {
    expect(getProviderFields('azure').map(field => field.key)).toEqual([
      'resourceName',
      'apiKey'
    ]);
  });
});

describe('getProviderFieldErrors', () => {
  let azure = getProviderFields('azure');

  it('requires every field', () => {
    expect(getProviderFieldErrors(azure, { resourceName: '', apiKey: ' ' })).toEqual({
      resourceName: 'Resource Name is required',
      apiKey: 'API Key is required'
    });
  });

  it('checks patterns', () => {
    let errors = getProviderFieldErrors(azure, { resourceName: '-Bad', apiKey: 'k' });
    expect(Object.keys(errors)).toEqual(['resourceName']);
  });

  it('lets secrets stay blank when replacing', () => {
    expect(
      getProviderFieldErrors(
        azure,
        { resourceName: 'acme-east', apiKey: '' },
        { secretsOptional: true }
      )
    ).toEqual({});
  });
});

describe('toConnectionCredentials', () => {
  let azure = getProviderFields('azure');

  it('splits credentials and config', () => {
    expect(toConnectionCredentials(azure, { resourceName: 'acme', apiKey: ' key ' })).toEqual({
      credentials: { apiKey: 'key' },
      config: { resourceName: 'acme' }
    });
  });

  it('only sends what changed', () => {
    let current = { config: { resourceName: 'acme', region: 'eu' } };

    expect(
      toConnectionCredentials(azure, { resourceName: 'acme', apiKey: '' }, current)
    ).toEqual({});
    expect(
      toConnectionCredentials(azure, { resourceName: 'acme2', apiKey: '' }, current)
    ).toEqual({
      config: { resourceName: 'acme2', region: 'eu' }
    });
  });

  it('prefills config values', () => {
    expect(getInitialFieldValues(azure, { resourceName: 'acme' })).toEqual({
      resourceName: 'acme',
      apiKey: ''
    });
  });
});
