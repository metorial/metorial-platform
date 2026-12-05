import type { CallOptions } from '@mtsrc/ai-gateway-dialects';
import { describe, expect, it } from 'vitest';
import type { ProviderPromptCaching } from '@mtsrc/ai-gateway-providers';
import { applyOverrides, applyPromptCaching, promptStats } from '../src/lib/options';

let options: CallOptions = {
  prompt: [
    { role: 'system', content: 'Be brief.' },
    { role: 'user', content: [{ type: 'text', text: 'Hi' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Hello' }] }
  ],
  maxOutputTokens: 1000,
  temperature: 1,
  reasoning: 'high'
};

describe('applyOverrides', () => {
  it('returns the options unchanged without overrides', () => {
    expect(applyOverrides(options, null)).toBe(options);
  });

  it('lets each override win over the caller', () => {
    expect(
      applyOverrides(options, {
        maxOutputTokens: 10,
        temperature: 0,
        reasoningEffort: 'minimal'
      })
    ).toMatchObject({ maxOutputTokens: 10, temperature: 0, reasoning: 'minimal' });
  });

  it('keeps caller values the overrides leave unset', () => {
    expect(applyOverrides(options, { temperature: 0.5 })).toMatchObject({
      maxOutputTokens: 1000,
      temperature: 0.5,
      reasoning: 'high'
    });
  });
});

let anthropicCaching: ProviderPromptCaching = {
  pricing: { defaultWriteTtl: '5m' },
  automatic: 'anthropic_cache_control'
};

let openaiCaching: ProviderPromptCaching = {
  pricing: { defaultWriteTtl: '30m' },
  automatic: 'openai_prompt_cache_key'
};

let breakpoint = { anthropic: { cacheControl: { type: 'ephemeral', ttl: '1h' } } };

describe('applyPromptCaching', () => {
  let apply = (d: Partial<Parameters<typeof applyPromptCaching>[0]>) =>
    applyPromptCaching({
      options,
      caching: anthropicCaching,
      mode: 'auto',
      affinityKey: 'affinity',
      ...d
    });

  it('leaves every request alone when the mode is off', () => {
    expect(apply({ mode: 'off' })).toBe(options);
    expect(apply({ mode: 'off', caching: openaiCaching })).toBe(options);
  });

  it('adds a request-level breakpoint for Anthropic', () => {
    expect(apply({}).providerOptions).toEqual({
      anthropic: { cacheControl: { type: 'ephemeral' } }
    });
  });

  it('keeps the breakpoints a request sets itself', () => {
    let onPart: CallOptions = {
      ...options,
      prompt: [
        { role: 'user', content: [{ type: 'text', text: 'Doc', providerOptions: breakpoint }] }
      ]
    };
    let onTool: CallOptions = {
      ...options,
      tools: [
        {
          type: 'function',
          name: 'x',
          inputSchema: { type: 'object' },
          providerOptions: breakpoint
        }
      ]
    };
    let onMessage: CallOptions = {
      ...options,
      prompt: [{ role: 'system', content: 'Long', providerOptions: breakpoint }]
    };

    expect(apply({ options: onPart })).toBe(onPart);
    expect(apply({ options: onTool })).toBe(onTool);
    expect(apply({ options: onMessage })).toBe(onMessage);
  });

  it('sends the affinity key as the OpenAI prompt cache key', () => {
    expect(apply({ caching: openaiCaching }).providerOptions).toEqual({
      openai: { promptCacheKey: 'affinity' }
    });
  });

  it('keeps a caller prompt cache key and adds none without an affinity key', () => {
    let keyed: CallOptions = {
      ...options,
      providerOptions: { openai: { promptCacheKey: 'mine', user: 'u1' } }
    };

    expect(apply({ caching: openaiCaching, options: keyed })).toBe(keyed);
    expect(apply({ caching: openaiCaching, affinityKey: null })).toBe(options);
  });

  it('leaves providers without automatic caching alone', () => {
    expect(apply({ caching: null })).toBe(options);
    expect(apply({ caching: { pricing: { defaultWriteTtl: null }, automatic: null } })).toBe(
      options
    );
  });
});

describe('promptStats', () => {
  it('counts conversation messages and tools', () => {
    expect(
      promptStats({
        ...options,
        tools: [{ type: 'function', name: 'x', inputSchema: { type: 'object' } }]
      })
    ).toEqual({ messageCount: 2, toolCount: 1, maxOutputTokens: 1000 });
  });
});
