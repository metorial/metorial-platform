import { describe, expect, it } from 'vitest';
import { parse, parseError, runDialect } from './harness';

let breakpoint = (ttl?: '5m' | '1h') => ({
  anthropic: { cacheControl: { type: 'ephemeral', ...(ttl ? { ttl } : {}) } }
});

let tool = (extra: Record<string, unknown> = {}) => ({
  type: 'function',
  function: { name: 'lookup', parameters: { type: 'object' } },
  ...extra
});

describe('prompt caching: openai chat', () => {
  let base = { model: 'anthropic/claude-test' };

  it('reads cache_control on content parts of every role and on tools', () => {
    let request = parse('openai_chat', {
      ...base,
      messages: [
        {
          role: 'system',
          content: [
            { type: 'text', text: 'Rules', cache_control: { type: 'ephemeral', ttl: '1h' } },
            { type: 'text', text: 'Today' }
          ]
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Doc', cache_control: { type: 'ephemeral' } },
            {
              type: 'image_url',
              image_url: { url: 'data:image/png;base64,AAAA' },
              cache_control: { type: 'ephemeral' }
            }
          ]
        },
        {
          role: 'assistant',
          content: [{ type: 'text', text: 'Noted', cache_control: { type: 'ephemeral' } }],
          tool_calls: [
            { id: 'call_1', type: 'function', function: { name: 'lookup', arguments: '{}' } }
          ]
        },
        {
          role: 'tool',
          tool_call_id: 'call_1',
          content: [{ type: 'text', text: 'Found', cache_control: { type: 'ephemeral' } }]
        }
      ],
      tools: [tool({ cache_control: { type: 'ephemeral' } })]
    });

    let [rules, today, user, assistant, toolMessage] = request.options.prompt as any[];

    expect(rules).toEqual({
      role: 'system',
      content: 'Rules',
      providerOptions: breakpoint('1h')
    });
    expect(today).toEqual({ role: 'system', content: 'Today' });
    expect(user.content[0].providerOptions).toEqual(breakpoint());
    expect(user.content[1].providerOptions).toEqual(breakpoint());
    expect(assistant.content[0].providerOptions).toEqual(breakpoint());
    expect(toolMessage.content[0].providerOptions).toEqual(breakpoint());
    expect((request.options.tools![0] as any).providerOptions).toEqual(breakpoint());
  });

  it('rejects a malformed cache_control with its path', () => {
    let error = parseError('openai_chat', {
      ...base,
      messages: [
        {
          role: 'user',
          content: [{ type: 'text', text: 'Doc', cache_control: { type: 'persistent' } }]
        }
      ]
    });

    expect(error).toMatchObject({
      status: 400,
      param: 'messages[0].content[0].cache_control.type'
    });

    expect(
      parseError('openai_chat', {
        ...base,
        messages: [{ role: 'user', content: 'Hi' }],
        tools: [tool({ cache_control: { type: 'ephemeral', ttl: '2h' } })]
      })
    ).toMatchObject({ status: 400, param: 'tools[0].cache_control.ttl' });
  });

  it('passes prompt_cache_retention through and rejects unknown values', () => {
    let request = parse('openai_chat', {
      ...base,
      messages: [{ role: 'user', content: 'Hi' }],
      prompt_cache_retention: '24h'
    });

    expect(request.options.providerOptions?.openai).toMatchObject({
      promptCacheRetention: '24h'
    });
    expect(
      parseError('openai_chat', {
        ...base,
        messages: [{ role: 'user', content: 'Hi' }],
        prompt_cache_retention: 'forever'
      })
    ).toMatchObject({ status: 400, param: 'prompt_cache_retention' });
  });

  it('reports cache writes and the Metorial price in usage', async () => {
    let run = await runDialect({
      dialect: 'openai_chat',
      body: { ...base, messages: [{ role: 'user', content: 'Hi' }] },
      script: {
        steps: [{ type: 'text', text: 'Hello' }],
        usage: { input: 10, output: 5, cacheWrite: 30 }
      },
      costOf: () => 0.0042
    });

    expect(run.response.usage).toMatchObject({
      prompt_tokens: 40,
      prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 30 },
      cost: 0.0042
    });
  });

  it('leaves the cost out when the Metorial price is unknown', async () => {
    let run = await runDialect({
      dialect: 'openai_chat',
      body: { ...base, messages: [{ role: 'user', content: 'Hi' }] },
      script: { steps: [{ type: 'text', text: 'Hello' }] },
      costOf: () => null
    });

    expect(run.response.usage).not.toHaveProperty('cost');
  });
});

describe('prompt caching: open responses', () => {
  let base = { model: 'anthropic/claude-test' };

  it('reads cache_control on input content and function tools', () => {
    let request = parse('open_responses', {
      ...base,
      input: [
        {
          role: 'user',
          content: [{ type: 'input_text', text: 'Doc', cache_control: { type: 'ephemeral' } }]
        }
      ],
      tools: [
        {
          type: 'function',
          name: 'lookup',
          parameters: { type: 'object' },
          cache_control: { type: 'ephemeral', ttl: '1h' }
        }
      ],
      prompt_cache_retention: 'in_memory'
    });

    let user = request.options.prompt[0] as any;
    expect(user.content[0].providerOptions).toEqual(breakpoint());
    expect((request.options.tools![0] as any).providerOptions).toEqual(breakpoint('1h'));
    expect(request.options.providerOptions?.openai).toMatchObject({
      promptCacheRetention: 'in_memory'
    });
  });

  it('rejects a malformed cache_control with its path', () => {
    expect(
      parseError('open_responses', {
        ...base,
        input: [
          {
            role: 'user',
            content: [{ type: 'input_text', text: 'Doc', cache_control: 'yes' }]
          }
        ]
      })
    ).toMatchObject({ status: 400, param: 'input[0].content[0].cache_control' });
  });

  it('reports cache writes per lifetime, the retention and the Metorial price', async () => {
    let run = await runDialect({
      dialect: 'open_responses',
      body: { ...base, input: 'Hi', prompt_cache_retention: '24h' },
      script: {
        steps: [{ type: 'text', text: 'Hello' }],
        usage: {
          input: 10,
          output: 5,
          cacheWrite: 30,
          cacheWriteTtls: { '30m': 10, '12h': 20 }
        }
      },
      costOf: () => 0.01
    });

    expect(run.response.prompt_cache_retention).toBe('24h');
    expect(run.response.usage).toMatchObject({
      input_tokens_details: {
        cache_write_tokens: 30,
        cache_write_tokens_details: { ttl_30m_tokens: 10, ttl_12h_tokens: 20 }
      },
      cost: 0.01
    });
  });
});

describe('prompt caching: anthropic messages', () => {
  let base = {
    model: 'anthropic/claude-test',
    max_tokens: 100,
    messages: [{ role: 'user', content: 'Hi' }]
  };

  it('maps request-level cache_control to automatic caching', () => {
    let request = parse('anthropic_messages', {
      ...base,
      cache_control: { type: 'ephemeral', ttl: '1h' }
    });

    expect(request.options.providerOptions?.anthropic).toMatchObject({
      cacheControl: { type: 'ephemeral', ttl: '1h' }
    });
    expect(
      parseError('anthropic_messages', {
        ...base,
        cache_control: { type: 'ephemeral', ttl: '1d' }
      })
    ).toMatchObject({ status: 400, param: 'cache_control.ttl' });
  });

  it('reports cache writes per lifetime and the Metorial price', async () => {
    let run = await runDialect({
      dialect: 'anthropic_messages',
      body: base,
      script: {
        steps: [{ type: 'text', text: 'Hello' }],
        usage: { input: 10, output: 5, cacheWrite: 30, cacheWriteTtls: { '5m': 10, '1h': 20 } }
      },
      costOf: () => 0.02
    });

    expect(run.response.usage).toMatchObject({
      input_tokens: 10,
      cache_creation_input_tokens: 30,
      cache_creation: { ephemeral_5m_input_tokens: 10, ephemeral_1h_input_tokens: 20 },
      cost: 0.02
    });
  });
});
