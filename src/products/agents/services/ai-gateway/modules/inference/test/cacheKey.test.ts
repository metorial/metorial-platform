import type { CallOptions } from '@mtsrc/ai-gateway-dialects';
import { describe, expect, it } from 'vitest';
import { isCacheableRequest, responseCacheKey } from '../src/lib/cacheKey';

let options = (extra: Partial<CallOptions> = {}): CallOptions => ({
  prompt: [{ role: 'user', content: [{ type: 'text', text: 'Hello there' }] }],
  temperature: 0.2,
  ...extra
});

let keyOf = (d: Partial<Parameters<typeof responseCacheKey>[0]> = {}) =>
  responseCacheKey({
    instanceId: 'agin_1',
    tokenId: 'agtk_1',
    requestedModel: 'openai/gpt-test',
    virtualModelVersionId: null,
    options: options(),
    ...d
  });

describe('responseCacheKey', () => {
  it('is stable for the same request', () => {
    expect(keyOf()).toBe(keyOf());
    expect(keyOf()).toMatch(/^[0-9a-f]{64}$/);
  });

  it('ignores key order and undefined fields', () => {
    let reordered = {
      temperature: 0.2,
      maxOutputTokens: undefined,
      prompt: [{ content: [{ text: 'Hello there', type: 'text' }], role: 'user' }]
    } as unknown as CallOptions;

    expect(keyOf({ options: reordered })).toBe(keyOf());
  });

  it('changes with anything that changes the answer', () => {
    let base = keyOf();

    expect(keyOf({ options: options({ temperature: 0.3 }) })).not.toBe(base);
    expect(keyOf({ requestedModel: 'openai/gpt-other' })).not.toBe(base);
    expect(keyOf({ virtualModelVersionId: 'agvv_1' })).not.toBe(base);
    expect(keyOf({ virtualModelVersionId: 'agvv_2' })).not.toBe(
      keyOf({ virtualModelVersionId: 'agvv_1' })
    );
    expect(
      keyOf({
        options: options({
          prompt: [{ role: 'user', content: [{ type: 'text', text: 'Hello here' }] }]
        })
      })
    ).not.toBe(base);
    expect(
      keyOf({ options: options({ providerOptions: { openai: { reasoningEffort: 'high' } } }) })
    ).not.toBe(base);
  });

  it('separates tokens and instances', () => {
    expect(keyOf({ tokenId: 'agtk_2' })).not.toBe(keyOf());
    expect(keyOf({ tokenId: null })).not.toBe(keyOf());
    expect(keyOf({ instanceId: 'agin_2', tokenId: null })).not.toBe(keyOf({ tokenId: null }));
  });

  it('ignores provider options that only identify the caller', () => {
    expect(
      keyOf({
        options: options({
          providerOptions: { openai: { user: 'end-user-1', promptCacheKey: 'abc' } }
        })
      })
    ).toBe(keyOf());

    expect(
      keyOf({
        options: options({
          providerOptions: { openai: { user: 'end-user-1', reasoningEffort: 'low' } }
        })
      })
    ).toBe(
      keyOf({ options: options({ providerOptions: { openai: { reasoningEffort: 'low' } } }) })
    );
  });

  it('hashes inline file bytes by content', () => {
    let withFile = (data: Uint8Array) =>
      options({
        prompt: [
          {
            role: 'user',
            content: [{ type: 'file', mediaType: 'image/png', data: { type: 'data', data } }]
          }
        ]
      } as Partial<CallOptions>);

    expect(keyOf({ options: withFile(new Uint8Array([1, 2, 3])) })).toBe(
      keyOf({ options: withFile(new Uint8Array([1, 2, 3])) })
    );
    expect(keyOf({ options: withFile(new Uint8Array([1, 2, 3])) })).not.toBe(
      keyOf({ options: withFile(new Uint8Array([1, 2, 4])) })
    );
  });
});

describe('isCacheableRequest', () => {
  it('accepts text and inline files', () => {
    expect(isCacheableRequest(options())).toBe(true);
  });

  it('rejects files passed by URL', () => {
    expect(
      isCacheableRequest(
        options({
          prompt: [
            {
              role: 'user',
              content: [
                {
                  type: 'file',
                  mediaType: 'image/png',
                  data: { type: 'url', url: new URL('https://example.com/cat.png') }
                }
              ]
            }
          ]
        } as Partial<CallOptions>)
      )
    ).toBe(false);
  });
});
