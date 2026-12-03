import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import {
  createCollector,
  effectiveFinish,
  type CollectedResponse,
  type DialectAdapter,
  type GatewayError,
  type ParsedRequest,
  type ResponseContext,
  type SseEvent
} from '@mtsrc/ai-gateway-dialects';
import type { CacheHit, CacheWriter } from '@mtsrc/ai-gateway-module-cache';
import {
  cacheAgeHeader,
  cacheHeader,
  servedFromCacheUsage,
  type CacheControl,
  type GatewayPrincipal
} from '@mtsrc/ai-gateway-spec';
import type { InferenceCacheLog, InferenceOperation } from '@mtsrc/ai-gateway-store';
import { isCacheableRequest, responseCacheKey } from './cacheKey';
import { incompleteStreamError } from './errors';

let cacheableFinishes = new Set(['stop', 'length', 'tool-calls']);

export type InferenceResponseCache = {
  virtualModelVersionId: (d: { instanceId: string; model: string }) => Promise<string | null>;
  isModelAccessible: (d: {
    principal: GatewayPrincipal;
    modelSlug: string;
    virtualModelSlug?: string | null;
  }) => Promise<boolean>;
  lookup: (d: { instanceId: string; keyHash: string }) => Promise<CacheHit | null>;
  startWrite: (d: {
    instanceId: string;
    tokenId: string;
    keyHash: string;
    ttlSeconds: number;
    refresh: boolean;
  }) => CacheWriter;
};

export type CacheSession = {
  status: 'off' | 'bypass' | 'miss' | 'hit';
  hit?: CacheHit;
  startWrite?: () => CacheWriter;
};

export let openResponseCache = async (d: {
  cache: InferenceResponseCache | undefined;
  principal: GatewayPrincipal;
  control: CacheControl | undefined;
  parsed: ParsedRequest;
  operation: InferenceOperation;
}): Promise<CacheSession> => {
  let rules = d.principal.rules;
  if (!d.cache || !rules.responseCache.enabled || rules.data.zdrRequired) {
    return { status: 'off' };
  }
  if (d.operation != 'generate' && d.operation != 'stream') return { status: 'off' };

  let mode = d.control?.mode ?? 'default';
  if (mode == 'skip' || !isCacheableRequest(d.parsed.options)) return { status: 'bypass' };

  let cache = d.cache;
  let instanceId = d.principal.instance.id;
  let ttlSeconds = Math.min(
    d.control?.ttlSeconds ?? rules.responseCache.ttlSeconds,
    rules.responseCache.ttlSeconds
  );

  try {
    let virtualModelVersionId = await cache.virtualModelVersionId({
      instanceId,
      model: d.parsed.model
    });
    let keyHash = responseCacheKey({
      instanceId,
      tokenId: rules.responseCache.scope == 'token' ? d.principal.token.id : null,
      requestedModel: d.parsed.model,
      virtualModelVersionId,
      options: d.parsed.options
    });

    let startWrite = () =>
      cache.startWrite({
        instanceId,
        tokenId: d.principal.token.id,
        keyHash,
        ttlSeconds,
        refresh: mode == 'refresh'
      });

    let hit = mode == 'default' ? await cache.lookup({ instanceId, keyHash }) : null;

    // A hit skips routing, which is where model access rules are otherwise enforced. Provider
    // rules don't apply: a hit never calls a provider.
    if (
      hit &&
      !(await cache.isModelAccessible({
        principal: d.principal,
        modelSlug: hit.model.slug,
        virtualModelSlug: virtualModelVersionId ? d.parsed.model : null
      }))
    ) {
      hit.release();
      return { status: 'miss', startWrite };
    }

    return hit ? { status: 'hit', hit, startWrite } : { status: 'miss', startWrite };
  } catch (error) {
    console.warn('[ai-gateway] Response cache lookup failed, continuing without it', error);
    return { status: 'bypass' };
  }
};

export let cacheHitLog = (hit: CacheHit, now: Date): InferenceCacheLog => ({
  hit: true,
  sourceLogId: hit.sourceLogId,
  ageMs: Math.max(0, now.getTime() - hit.storedAt.getTime()),
  savedUsd: hit.billedCostUsd,
  servedUsage: hit.usage
});

export let cacheHitHeaders = (hit: CacheHit, now: Date) => ({
  [cacheHeader]: 'hit',
  [cacheAgeHeader]: String(
    Math.max(0, Math.floor((now.getTime() - hit.storedAt.getTime()) / 1000))
  )
});

// Failed, cancelled and unfinished responses never reach `commit`; only complete answers are kept.
export let commitCacheWrite = (
  writer: CacheWriter | null,
  d: {
    collected: CollectedResponse;
    sourceLogId: string;
    billedCostUsd: number;
    model: { id?: string; slug: string; labSlug: string };
  }
) => {
  if (!writer) return;

  if (!d.collected.finished || !cacheableFinishes.has(effectiveFinish(d.collected))) {
    writer.discard();
    return;
  }

  writer
    .commit({
      sourceLogId: d.sourceLogId,
      usage: d.collected.usage,
      billedCostUsd: d.billedCostUsd,
      model: d.model
    })
    .catch(error => console.warn('[ai-gateway] Could not write a cached response', error));
};

export type CachedOutcome = {
  status: 'succeeded' | 'failed' | 'cancelled';
  collected: CollectedResponse;
  response: unknown;
  error?: GatewayError;
};

// No provider read or wrote a prompt cache for a hit, so the client sees all input as served
// from cache.
let servedFromCache = (
  part: LanguageModelV4StreamPart,
  hit: CacheHit
): LanguageModelV4StreamPart => {
  if (part.type != 'finish') return part;

  let served = servedFromCacheUsage(hit.usage);

  return {
    ...part,
    usage: {
      inputTokens: {
        total: served.input.total,
        noCache: 0,
        cacheRead: served.input.cacheRead,
        cacheWrite: 0
      },
      outputTokens: { ...served.output }
    }
  };
};

// Replays stored stream parts through the caller's dialect, so a response cached through one
// API can be served to another. Returns null when the stored body cannot be read; the caller
// then serves the request as a miss.
export let replayCachedResponse = async (d: {
  hit: CacheHit;
  adapter: DialectAdapter;
  parsed: ParsedRequest;
  context: ResponseContext;
  clientClosedError: GatewayError;
  onDone: (outcome: CachedOutcome) => void;
}): Promise<
  { type: 'json'; body: unknown } | { type: 'stream'; events: ReadableStream<SseEvent> } | null
> => {
  let collector = createCollector();
  let respond = () =>
    d.adapter.toResponse({
      collected: collector.result(),
      context: d.context,
      request: d.parsed
    });

  if (!d.parsed.stream) {
    try {
      for await (let part of d.hit.parts) collector.push(servedFromCache(part, d.hit));
    } catch (error) {
      console.warn('[ai-gateway] Could not read a cached response', error);
      return null;
    }
    if (!collector.result().finished) return null;

    let response = respond();
    d.onDone({ status: 'succeeded', collected: collector.result(), response });

    return { type: 'json', body: response };
  }

  let first: IteratorResult<LanguageModelV4StreamPart>;
  try {
    first = await d.hit.parts.next();
  } catch (error) {
    console.warn('[ai-gateway] Could not read a cached response', error);
    return null;
  }
  if (first.done) return null;

  let encoder = d.adapter.createStreamEncoder({ context: d.context, request: d.parsed });
  let settled = false;

  let push = (stored: LanguageModelV4StreamPart, emit: (event: SseEvent) => void) => {
    let part = servedFromCache(stored, d.hit);
    collector.push(part);
    encoder.push(part).forEach(emit);
    if (part.type != 'finish') return false;

    settled = true;
    void d.hit.parts.return(undefined);
    d.onDone({ status: 'succeeded', collected: collector.result(), response: respond() });
    return true;
  };

  let fail = (
    status: 'failed' | 'cancelled',
    error: GatewayError,
    emit?: (event: SseEvent) => void
  ) => {
    if (settled) return;
    settled = true;

    if (emit) encoder.fail(error).forEach(emit);
    d.onDone({ status, collected: collector.result(), response: respond(), error });
  };

  let events = new ReadableStream<SseEvent>({
    start: controller => {
      if (push(first.value, event => controller.enqueue(event))) controller.close();
    },

    pull: async controller => {
      let emitted = false;
      let emit = (event: SseEvent) => {
        emitted = true;
        controller.enqueue(event);
      };

      while (!emitted) {
        let next: IteratorResult<LanguageModelV4StreamPart>;
        try {
          next = await d.hit.parts.next();
        } catch (error) {
          console.warn('[ai-gateway] A cached response broke off while streaming', error);
          fail('failed', incompleteStreamError, emit);
          controller.close();
          return;
        }

        if (settled) return;

        if (next.done) {
          fail('failed', incompleteStreamError, emit);
          controller.close();
          return;
        }

        if (push(next.value, emit)) {
          controller.close();
          return;
        }
      }
    },

    cancel: () => {
      void d.hit.parts.return(undefined);
      fail('cancelled', d.clientClosedError);
    }
  });

  return { type: 'stream', events };
};
