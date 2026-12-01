import { afterEach, describe, expect, it, vi } from 'vitest';
import { joinGatewayUrl, readGatewayResponseInfo, streamChatCompletion } from './client';
import { PlaygroundRequestError } from './errors';

let sseResponse = (chunks: string[], headers: Record<string, string> = {}) => {
  let encoder = new TextEncoder();
  let body = new ReadableStream<Uint8Array>({
    start: controller => {
      for (let chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    }
  });

  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream; charset=utf-8', ...headers }
  });
};

let data = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('joinGatewayUrl', () => {
  it('joins without doubling slashes', () => {
    expect(joinGatewayUrl('https://gw.example.com/', '/v1/chat/completions')).toBe(
      'https://gw.example.com/v1/chat/completions'
    );
  });
});

describe('readGatewayResponseInfo', () => {
  it('reads the routing and cache headers', () => {
    expect(
      readGatewayResponseInfo(
        new Headers({
          'x-metorial-request-id': 'aigil_1',
          'x-metorial-model': 'openai/gpt-5-mini',
          'x-metorial-provider': 'openai',
          'x-metorial-cache': 'HIT',
          'x-metorial-cache-age': '12'
        })
      )
    ).toEqual({
      requestId: 'aigil_1',
      model: 'openai/gpt-5-mini',
      provider: 'openai',
      cache: { status: 'hit', ageSeconds: 12 }
    });
  });
});

describe('streamChatCompletion', () => {
  it('sends the session token, metadata and cache headers and streams the reply', async () => {
    let fetchMock = vi.fn(async () =>
      sseResponse(
        [
          ': ping\n\n',
          data({
            model: 'openai/gpt-5-mini',
            choices: [{ index: 0, delta: { content: 'Hel' } }]
          }),
          data({ choices: [{ index: 0, delta: { content: 'lo' }, finish_reason: 'stop' }] }),
          data({
            choices: [],
            usage: { prompt_tokens: 3, completion_tokens: 2, cost: 0.0001 }
          }),
          'data: [DONE]\n\n'
        ],
        { 'x-metorial-request-id': 'aigil_1', 'x-metorial-provider': 'openai' }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    let updates: string[] = [];
    let result = await streamChatCompletion({
      url: 'https://gw.example.com/v1/chat/completions',
      token: 'tok_1',
      body: { model: 'smart-router', messages: [] },
      metadata: { session_id: 'ses_1' },
      cache: 'skip',
      signal: new AbortController().signal,
      onUpdate: state => updates.push(state.text)
    });

    let [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://gw.example.com/v1/chat/completions');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer tok_1',
      'x-metorial-metadata': '{"session_id":"ses_1"}',
      'x-metorial-cache': 'skip'
    });

    expect(result.completion.text).toBe('Hello');
    expect(result.completion.usage?.costUsd).toBe(0.0001);
    expect(result.requestId).toBe('aigil_1');
    expect(result.provider).toBe('openai');
    expect(result.model).toBe('openai/gpt-5-mini');
    expect(result.timeToFirstTokenMs).not.toBeNull();
    expect(updates).toContain('Hel');
  });

  it('throws a described error for non-2xx responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          {
            error: {
              message: 'Over limit',
              type: 'rate_limit_error',
              code: 'spend_limit_exceeded'
            }
          },
          { status: 429, headers: { 'x-metorial-request-id': 'aigil_2' } }
        )
      )
    );

    let error = await streamChatCompletion({
      url: 'https://gw.example.com/v1/chat/completions',
      token: 'tok',
      body: {},
      signal: new AbortController().signal
    }).catch(error => error);

    expect(error).toBeInstanceOf(PlaygroundRequestError);
    expect(error.error).toMatchObject({ kind: 'limit', title: 'Spend Limit Reached' });
    expect(error.requestId).toBe('aigil_2');
  });

  it('omits empty metadata and the default cache mode', async () => {
    let fetchMock = vi.fn(async () => sseResponse(['data: [DONE]\n\n']));
    vi.stubGlobal('fetch', fetchMock);

    await streamChatCompletion({
      url: 'https://gw.example.com/v1/chat/completions',
      token: 'tok',
      body: {},
      metadata: {},
      cache: 'default',
      signal: new AbortController().signal
    });

    let init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).not.toHaveProperty('x-metorial-metadata');
    expect(init.headers).not.toHaveProperty('x-metorial-cache');
  });
});
