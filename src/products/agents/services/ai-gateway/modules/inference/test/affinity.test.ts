import type { CallOptions } from '@mtsrc/ai-gateway-dialects';
import { describe, expect, it } from 'vitest';
import { promptAffinityKey } from '../src/lib/affinity';
import { principalWith } from './fixtures';

let opening: CallOptions['prompt'] = [
  { role: 'system', content: 'You are a support agent.' },
  { role: 'user', content: [{ type: 'text', text: 'My order is late.' }] }
];

let options = (prompt = opening, extra: Partial<CallOptions> = {}): CallOptions => ({
  prompt,
  ...extra
});

let principal = (d: { instanceId?: string; tokenId?: string } = {}) => {
  let value = principalWith();
  value.instance.id = d.instanceId ?? 'agin_1';
  value.token.id = d.tokenId ?? 'agtk_1';
  return value;
};

let keyOf = (
  d: Partial<Parameters<typeof promptAffinityKey>[0]> & {
    tokenId?: string;
    instanceId?: string;
  } = {}
) =>
  promptAffinityKey({
    options: d.options ?? options(),
    principal: d.principal ?? principal(d),
    scope: d.scope ?? 'instance'
  });

describe('promptAffinityKey', () => {
  it('stays the same across the turns of one conversation', () => {
    let laterTurn = options([
      ...opening,
      { role: 'assistant', content: [{ type: 'text', text: 'Let me check.' }] },
      { role: 'user', content: [{ type: 'text', text: 'Any news?' }] }
    ]);

    expect(keyOf({ options: laterTurn })).toBe(keyOf());
    expect(keyOf()).toMatch(/^[0-9a-f]{32}$/);
  });

  it('separates conversations with a different opening', () => {
    let other = options([
      opening[0]!,
      { role: 'user', content: [{ type: 'text', text: 'Where is my refund?' }] }
    ]);

    expect(keyOf({ options: other })).not.toBe(keyOf());
  });

  it('groups tokens of one instance unless the scope is the token', () => {
    expect(keyOf({ tokenId: 'agtk_2' })).toBe(keyOf());
    expect(keyOf({ scope: 'token', tokenId: 'agtk_2' })).not.toBe(keyOf({ scope: 'token' }));
  });

  it('never groups two instances', () => {
    expect(keyOf({ instanceId: 'agin_2' })).not.toBe(keyOf());
    expect(keyOf({ instanceId: 'agin_2', scope: 'token' })).not.toBe(
      keyOf({ scope: 'token' })
    );
  });

  it('uses the caller prompt cache key instead of the opening', () => {
    let keyed = (prompt: CallOptions['prompt']) =>
      keyOf({
        options: options(prompt, { providerOptions: { openai: { promptCacheKey: 'c1' } } })
      });

    expect(keyed(opening)).toBe(
      keyed([{ role: 'user', content: [{ type: 'text', text: 'x' }] }])
    );
    expect(keyed(opening)).not.toBe(keyOf());
  });

  it('returns no key when affinity is off', () => {
    expect(keyOf({ scope: 'off' })).toBeNull();
  });
});
