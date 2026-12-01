import { describe, expect, it } from 'vitest';
import { parsePromptCacheMode } from '../src/cache';

describe('parsePromptCacheMode', () => {
  it('reads auto and off in any case and leaves a missing header to the setting', () => {
    expect(parsePromptCacheMode(' Auto ')).toEqual({ mode: 'auto' });
    expect(parsePromptCacheMode('off')).toEqual({ mode: 'off' });
    expect(parsePromptCacheMode(undefined)).toEqual({ mode: undefined });
    expect(parsePromptCacheMode('')).toEqual({ mode: undefined });
  });

  it('rejects anything else', () => {
    expect(parsePromptCacheMode('always')).toEqual({
      error: 'The x-metorial-prompt-cache header must be "auto" or "off".'
    });
  });
});
