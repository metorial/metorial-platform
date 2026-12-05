import { describe, expect, it } from 'vitest';
import {
  getAvailabilityKind,
  getModelAvailability,
  getModelCapabilities,
  isConnectableProvider
} from './model';

describe('getModelAvailability', () => {
  it('returns null when the model has no availability', () => {
    expect(getModelAvailability({ id: 'm' })).toBeNull();
    expect(getModelAvailability({ availability: null })).toBeNull();
  });

  it('keeps known values only', () => {
    expect(
      getModelAvailability({
        availability: { via: ['connection', 'bogus', 'metorial'], providers: ['openai', 4] }
      })
    ).toEqual({ via: ['connection', 'metorial'], providers: ['openai'] });
  });
});

describe('getAvailabilityKind', () => {
  it('prefers connections over Metorial', () => {
    expect(getAvailabilityKind({ via: ['metorial', 'connection'], providers: [] })).toBe(
      'connection'
    );
    expect(getAvailabilityKind({ via: ['metorial'], providers: [] })).toBe('metorial');
    expect(getAvailabilityKind({ via: [], providers: [] })).toBe('none');
  });
});

describe('getModelCapabilities', () => {
  it('maps capabilities and modalities', () => {
    expect(
      getModelCapabilities({
        kind: 'chat',
        modalities: { input: ['text', 'image'], output: ['text'] },
        capabilities: {
          tools: true,
          toolChoice: null,
          structuredOutput: false,
          reasoning: { toggle: true, effort: null },
          temperature: true,
          promptCaching: null,
          attachments: false
        }
      })
    ).toEqual(['tools', 'vision', 'reasoning']);
  });

  it('marks embedding models', () => {
    expect(
      getModelCapabilities({
        kind: 'embedding',
        modalities: { input: ['text'], output: [] },
        capabilities: {
          tools: false,
          toolChoice: null,
          structuredOutput: false,
          reasoning: null,
          temperature: false,
          promptCaching: { implicit: true, explicit: false, ttls: [] },
          attachments: false
        }
      })
    ).toEqual(['caching', 'embeddings']);
  });
});

describe('isConnectableProvider', () => {
  it('excludes Metorial, decision providers and unsupported ones', () => {
    let base = {
      slug: 'openai',
      kind: 'first_party' as const,
      supported: true,
      status: 'active' as const
    };

    expect(isConnectableProvider(base)).toBe(true);
    expect(isConnectableProvider({ ...base, slug: 'metorial', kind: 'metorial' })).toBe(false);
    expect(isConnectableProvider({ ...base, kind: 'decision' })).toBe(false);
    expect(isConnectableProvider({ ...base, supported: false })).toBe(false);
  });
});
