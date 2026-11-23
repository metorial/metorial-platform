import type { LanguageModelV4, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import type { CacheCommit } from '@mtsrc/ai-gateway-module-cache';
import {
  decodePart,
  encodePart,
  isStoredPart
} from '@mtsrc/ai-gateway-module-cache/src/lib/codec';
import { isModelAllowed } from '@mtsrc/ai-gateway-module-routing/src/lib/allowedModels';
import { emptyUsage, type ResolvedInstanceSettings } from '@mtsrc/ai-gateway-spec';
import { createMockModel } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it, vi } from 'vitest';
import type { InferenceResponseCache } from '../src/lib/cache';
import type { InferenceResult } from '../src/lib/runner';
import {
  bodies,
  dialects,
  eventData,
  principalWith,
  readEvents,
  setupRunner,
  textParts
} from './fixtures';

let storedAt = new Date(1_699_999_990_000);

let createMemoryCache = (d: { versionId?: string | null } = {}) => {
  let entries = new Map<string, { lines: string[]; commit: CacheCommit }>();
  let lookups: string[] = [];
  let writes: Parameters<InferenceResponseCache['startWrite']>[0][] = [];
  let discarded = 0;
  let released = 0;

  let cache: InferenceResponseCache = {
    virtualModelVersionId: async () => d.versionId ?? null,
    isModelAllowed,
    lookup: async ({ keyHash }) => {
      lookups.push(keyHash);

      let entry = entries.get(keyHash);
      if (!entry) return null;

      return {
        entryId: 'agrc_1',
        sourceLogId: entry.commit.sourceLogId,
        storedAt,
        usage: entry.commit.usage,
        billedCostUsd: entry.commit.billedCostUsd,
        model: entry.commit.model,
        parts: (async function* () {
          for (let line of entry.lines) yield decodePart(line);
        })(),
        release: () => {
          released++;
        }
      };
    },
    startWrite: write => {
      writes.push(write);
      let lines: string[] = [];

      return {
        push: part => {
          if (isStoredPart(part)) lines.push(encodePart(part));
        },
        commit: async commit => {
          entries.set(write.keyHash, { lines, commit });
        },
        discard: () => {
          discarded++;
        }
      };
    }
  };

  return {
    cache,
    entries,
    lookups,
    writes,
    get discarded() {
      return discarded;
    },
    get released() {
      return released;
    }
  };
};

let caching = (
  overrides: Partial<ResolvedInstanceSettings['caching']> = {}
): Partial<ResolvedInstanceSettings> => ({
  caching: { enabled: true, ttlSeconds: 3600, scope: 'token', ...overrides }
});

let partsModel = (parts: LanguageModelV4StreamPart[]): LanguageModelV4 => ({
  ...createMockModel({ steps: [] }),
  doStream: async () => ({
    stream: new ReadableStream<LanguageModelV4StreamPart>({
      start: controller => {
        parts.forEach(part => controller.enqueue(part));
        controller.close();
      }
    })
  })
});

let hello = () => createMockModel({ steps: [{ type: 'text', text: 'Hello world' }] });

let expectJson = (result: InferenceResult) => {
  if (result.type != 'json') throw new Error(`Expected json, got ${JSON.stringify(result)}`);
  return result;
};

let expectStream = (result: InferenceResult) => {
  if (result.type != 'stream') throw new Error(`Expected a stream, got ${result.type}`);
  return result;
};

let tick = () => new Promise(resolve => setTimeout(resolve, 0));

let streamText = (events: unknown[]) => JSON.stringify(events);

describe('response caching', () => {
  it('stores a complete response and serves the next identical request from it', async () => {
    let memory = createMemoryCache();
    let { run, deps, logs } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
    let principal = principalWith(caching());

    let first = expectJson(
      await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal)
    );
    await tick();

    expect(first.headers['x-metorial-cache']).toBe('miss');
    expect(memory.entries.size).toBe(1);
    expect(memory.writes[0]).toMatchObject({
      instanceId: 'agin_1',
      tokenId: 'agtk_1',
      ttlSeconds: 3600,
      refresh: false
    });

    let second = expectJson(
      await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal)
    );

    expect(deps.createModel).toHaveBeenCalledTimes(1);
    expect(second.headers).toMatchObject({
      'x-metorial-cache': 'hit',
      'x-metorial-model': 'openai/gpt-test',
      'x-metorial-request-id': 'aglg_2'
    });
    expect(Number(second.headers['x-metorial-cache-age'])).toBeGreaterThanOrEqual(0);
    expect(second.headers['x-metorial-provider']).toBeUndefined();
    expect(second.body).toMatchObject({
      id: 'chatcmpl-aglg_2',
      model: 'openai/gpt-test',
      choices: [{ message: { content: 'Hello world' }, finish_reason: 'stop' }]
    });

    expect(logs).toHaveLength(2);
    let hit = logs[1]!.log;
    expect(hit).toMatchObject({
      _id: 'aglg_2',
      status: 'succeeded',
      finishReason: 'stop',
      model: { slug: 'openai/gpt-test' },
      usage: emptyUsage(),
      cache: { hit: true, sourceLogId: 'aglg_1', servedUsage: logs[0]!.log.usage }
    });
    expect(second.body).toMatchObject({
      usage: {
        prompt_tokens: 12,
        completion_tokens: 7,
        prompt_tokens_details: { cached_tokens: 12 },
        cost: 0
      }
    });
    expect(hit.cache!.ageMs).toBeGreaterThan(0);
    expect(hit.cache!.savedUsd).toBeGreaterThan(0);
    expect(hit.attempts).toEqual([]);
    expect(logs[0]!.log.cache).toBeUndefined();
  });

  it.each(dialects)(
    'replays a buffered response as a stream and back in %s',
    async dialect => {
      let memory = createMemoryCache();
      let { run, deps } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
      let principal = principalWith(caching());

      expectJson(await run({ dialect, body: bodies[dialect]() }, principal));
      await tick();

      let streamed = expectStream(
        await run({ dialect, body: bodies[dialect]({ stream: true }) }, principal)
      );
      expect(streamed.headers['x-metorial-cache']).toBe('hit');
      let events = streamText(eventData(await readEvents(streamed.events)));
      expect(events).toContain('Hell');
      expect(events).toContain('rld');

      let buffered = expectJson(await run({ dialect, body: bodies[dialect]() }, principal));
      expect(buffered.headers['x-metorial-cache']).toBe('hit');
      expect(JSON.stringify(buffered.body)).toContain('Hello world');

      expect(deps.createModel).toHaveBeenCalledTimes(1);
    }
  );

  it('stores streamed responses too', async () => {
    let memory = createMemoryCache();
    let { run, deps, logs } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
    let principal = principalWith(caching());

    let first = expectStream(
      await run(
        { dialect: 'openai_chat', body: bodies.openai_chat({ stream: true }) },
        principal
      )
    );
    await readEvents(first.events);
    await tick();

    let second = expectJson(
      await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal)
    );
    expect(second.headers['x-metorial-cache']).toBe('hit');
    expect(deps.createModel).toHaveBeenCalledTimes(1);
    expect(logs[1]!.log.cache).toMatchObject({ hit: true, sourceLogId: 'aglg_1' });
  });

  it('skips the cache entirely for x-metorial-cache: skip', async () => {
    let memory = createMemoryCache();
    let { run } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
    let principal = principalWith(caching());

    let result = expectJson(
      await run(
        { dialect: 'openai_chat', body: bodies.openai_chat(), cache: { mode: 'skip' } },
        principal
      )
    );
    await tick();

    expect(result.headers['x-metorial-cache']).toBe('bypass');
    expect(memory.lookups).toEqual([]);
    expect(memory.writes).toEqual([]);
  });

  it('calls the model and overwrites the entry for x-metorial-cache: refresh', async () => {
    let memory = createMemoryCache();
    let { run, deps } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
    let principal = principalWith(caching());

    await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal);
    await tick();

    let refreshed = expectJson(
      await run(
        { dialect: 'openai_chat', body: bodies.openai_chat(), cache: { mode: 'refresh' } },
        principal
      )
    );
    await tick();

    expect(refreshed.headers['x-metorial-cache']).toBe('miss');
    expect(deps.createModel).toHaveBeenCalledTimes(2);
    expect(memory.lookups).toHaveLength(1);
    expect(memory.writes[1]).toMatchObject({ refresh: true });
    expect(memory.entries.values().next().value!.commit.sourceLogId).toBe('aglg_2');
  });

  it('uses the shorter of the requested and the configured ttl', async () => {
    let memory = createMemoryCache();
    let { run } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
    let principal = principalWith(caching({ ttlSeconds: 600 }));

    await run(
      {
        dialect: 'openai_chat',
        body: bodies.openai_chat(),
        cache: { mode: 'default', ttlSeconds: 60 }
      },
      principal
    );
    await run(
      {
        dialect: 'openai_chat',
        body: bodies.openai_chat({ temperature: 1 }),
        cache: { mode: 'default', ttlSeconds: 86_400 }
      },
      principal
    );

    expect(memory.writes.map(write => write.ttlSeconds)).toEqual([60, 600]);
  });

  it('does nothing when caching is off or zero data retention is required', async () => {
    let memory = createMemoryCache();
    let { run } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });

    for (let principal of [
      principalWith(),
      principalWith({ ...caching(), zdrRequired: true })
    ]) {
      let result = expectJson(
        await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal)
      );
      expect(result.headers['x-metorial-cache']).toBeUndefined();
    }

    await tick();
    expect(memory.lookups).toEqual([]);
    expect(memory.writes).toEqual([]);
  });

  it('bypasses requests with files passed by URL', async () => {
    let memory = createMemoryCache();
    let { run } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });

    let result = expectJson(
      await run(
        {
          dialect: 'openai_chat',
          body: bodies.openai_chat({
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: 'What is this?' },
                  { type: 'image_url', image_url: { url: 'https://example.com/cat.png' } }
                ]
              }
            ]
          })
        },
        principalWith(caching())
      )
    );

    expect(result.headers['x-metorial-cache']).toBe('bypass');
    expect(memory.writes).toEqual([]);
  });

  it('never stores responses that did not finish cleanly', async () => {
    let memory = createMemoryCache();
    let { run } = setupRunner({
      models: {
        off_1: partsModel([
          ...textParts('Partial'),
          { type: 'text-end', id: '0' },
          {
            type: 'finish',
            finishReason: { unified: 'content-filter', raw: 'content_filter' },
            usage: {
              inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 5, text: 5, reasoning: 0 }
            }
          }
        ])
      },
      cache: memory.cache
    });

    await run(
      { dialect: 'openai_chat', body: bodies.openai_chat() },
      principalWith(caching())
    );
    await tick();

    expect(memory.writes).toHaveLength(1);
    expect(memory.entries.size).toBe(0);
    expect(memory.discarded).toBe(1);
  });

  it('keeps tokens apart with the token scope and shares with the instance scope', async () => {
    for (let [scope, expected] of [
      ['token', 'miss'],
      ['instance', 'hit']
    ] as const) {
      let memory = createMemoryCache();
      let { run } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
      let principal = principalWith(caching({ scope }));
      let otherToken = { ...principal, token: { ...principal.token, id: 'agtk_2' } };

      await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal);
      await tick();

      let result = expectJson(
        await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, otherToken)
      );
      expect(result.headers['x-metorial-cache']).toBe(expected);
    }
  });

  it("does not serve a hit for a model outside the token's allow-list", async () => {
    let memory = createMemoryCache();
    let { run, deps } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
    let principal = principalWith(caching({ scope: 'instance' }));
    let restricted = {
      ...principal,
      token: { ...principal.token, id: 'agtk_2', allowedModels: ['anthropic/claude-test'] }
    };

    await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal);
    await tick();

    let result = expectJson(
      await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, restricted)
    );
    expect(result.headers['x-metorial-cache']).toBe('miss');
    expect(deps.createModel).toHaveBeenCalledTimes(2);
    expect(memory.released).toBe(1);
  });

  it('serves the request without the cache when the lookup fails', async () => {
    let memory = createMemoryCache();
    memory.cache.lookup = vi.fn(async () => {
      throw new Error('object storage is down');
    });
    let { run } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });

    let result = expectJson(
      await run(
        { dialect: 'openai_chat', body: bodies.openai_chat() },
        principalWith(caching())
      )
    );

    expect(result.headers['x-metorial-cache']).toBe('bypass');
    expect(JSON.stringify(result.body)).toContain('Hello world');
  });

  it('falls back to the model when a stored body cannot be read', async () => {
    let memory = createMemoryCache();
    let { run, deps } = setupRunner({ models: { off_1: hello() }, cache: memory.cache });
    let principal = principalWith(caching());

    await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal);
    await tick();
    memory.entries.values().next().value!.lines = [];

    let result = expectJson(
      await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal)
    );
    expect(result.headers['x-metorial-cache']).toBe('miss');
    expect(deps.createModel).toHaveBeenCalledTimes(2);
  });

  it('logs a cancelled replay when the client goes away mid-stream', async () => {
    let memory = createMemoryCache();
    let { run, logs } = setupRunner({
      models: {
        off_1: partsModel([
          ...textParts('One'),
          { type: 'text-delta', id: '0', delta: ' two' },
          { type: 'text-delta', id: '0', delta: ' three' },
          { type: 'text-end', id: '0' },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: 'stop' },
            usage: {
              inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 5, text: 5, reasoning: 0 }
            }
          }
        ])
      },
      cache: memory.cache
    });
    let principal = principalWith(caching());

    await run({ dialect: 'openai_chat', body: bodies.openai_chat() }, principal);
    await tick();

    let replay = expectStream(
      await run(
        { dialect: 'openai_chat', body: bodies.openai_chat({ stream: true }) },
        principal
      )
    );
    let reader = replay.events.getReader();
    await reader.read();
    await reader.cancel();

    expect(logs[1]!.log).toMatchObject({ status: 'cancelled', cache: { hit: true } });
  });
});
