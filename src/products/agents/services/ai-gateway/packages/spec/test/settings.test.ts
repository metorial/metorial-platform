import { describe, expect, it } from 'vitest';
import { mergeSettings, resolveInstanceSettings } from '../src/settings';

describe('mergeSettings', () => {
  it('keeps fields of a setting that the change leaves out', () => {
    let merged = mergeSettings(
      { contentLogging: { enabled: false, retentionDays: 30 }, fallbacks: { enabled: false } },
      { contentLogging: { enabled: true } }
    );

    expect(merged).toEqual({
      contentLogging: { enabled: true, retentionDays: 30 },
      fallbacks: { enabled: false }
    });
  });

  it('changes a single field without the rest of its setting', () => {
    let merged = mergeSettings(
      { contentLogging: { enabled: true } },
      { contentLogging: { retentionDays: 14 } }
    );

    expect(resolveInstanceSettings(merged).contentLogging).toEqual({
      enabled: true,
      retentionDays: 14
    });
  });

  it('ignores undefined changes', () => {
    let merged = mergeSettings(
      { zeroDataRetention: { required: true } },
      { zeroDataRetention: { required: undefined }, metorialModels: undefined }
    );

    expect(merged).toEqual({ zeroDataRetention: { required: true } });
  });

  it('replaces the guardrail policy as a whole and clears it with null', () => {
    let current = {
      guardrails: { pii: { input: 'redact' as const }, secrets: { input: 'block' as const } }
    };

    expect(mergeSettings(current, { guardrails: { secrets: { input: 'flag' } } })).toEqual({
      guardrails: { secrets: { input: 'flag' } }
    });
    expect(mergeSettings(current, { guardrails: null })).toEqual({ guardrails: null });
    expect(
      resolveInstanceSettings(mergeSettings(current, { guardrails: null })).guardrails
    ).toBe(null);
  });
});

describe('prompt caching settings', () => {
  it('defaults to no automatic caching and instance affinity', () => {
    expect(resolveInstanceSettings({}).promptCaching).toEqual({
      mode: 'off',
      affinity: 'instance'
    });
  });

  it('changes one field without resetting the other', () => {
    let merged = mergeSettings(
      { promptCaching: { mode: 'auto', affinity: 'token' } },
      { promptCaching: { affinity: 'off' } }
    );

    expect(resolveInstanceSettings(merged).promptCaching).toEqual({
      mode: 'auto',
      affinity: 'off'
    });
  });
});
