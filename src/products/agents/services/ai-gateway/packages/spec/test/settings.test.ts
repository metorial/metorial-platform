import { describe, expect, it } from 'vitest';
import { mergeSettings, resolveInstanceSettings } from '../src/settings';

describe('mergeSettings', () => {
  it('keeps settings that the change leaves out', () => {
    let merged = mergeSettings(
      { contentLogging: { retentionDays: 30 }, fallbacks: { enabled: false } },
      { metorialModels: { enabled: false } }
    );

    expect(merged).toEqual({
      contentLogging: { retentionDays: 30 },
      fallbacks: { enabled: false },
      metorialModels: { enabled: false }
    });
  });

  it('ignores undefined changes', () => {
    let merged = mergeSettings(
      { fallbacks: { enabled: false } },
      { fallbacks: { enabled: undefined }, metorialModels: undefined }
    );

    expect(merged).toEqual({ fallbacks: { enabled: false } });
  });
});

describe('resolveInstanceSettings', () => {
  it('fills defaults', () => {
    expect(resolveInstanceSettings({})).toEqual({
      contentLogging: { retentionDays: 7 },
      metorialModelsEnabled: true,
      fallbacksEnabled: true
    });
  });
});
