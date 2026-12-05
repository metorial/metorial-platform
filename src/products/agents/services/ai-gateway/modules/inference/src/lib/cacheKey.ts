import type { CallOptions } from '@mtsrc/ai-gateway-dialects';
import { createHash } from 'crypto';

let keyVersion = 2;

// Provider options that identify the caller or steer provider-side caching but never change
// what the model answers. Anthropic breakpoints sit on prompt parts and tools as well as on the
// request, so they are dropped wherever provider options appear.
let ignoredProviderOptions: Record<string, string[]> = {
  openai: ['user', 'safetyIdentifier', 'promptCacheKey', 'promptCacheRetention'],
  anthropic: ['cacheControl']
};

let relevantProviderOptions = (providerOptions: CallOptions['providerOptions']) => {
  if (!providerOptions) return undefined;

  let relevant = Object.entries(providerOptions).flatMap(([namespace, options]) => {
    let ignored = ignoredProviderOptions[namespace] ?? [];
    let kept = Object.entries(options).filter(
      ([key, value]) => !ignored.includes(key) && value !== undefined
    );
    return kept.length ? [[namespace, Object.fromEntries(kept)]] : [];
  });

  return relevant.length ? Object.fromEntries(relevant) : undefined;
};

let canonical = (value: unknown): unknown => {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof URL) return value.href;
  if (value instanceof Uint8Array) return Buffer.from(value).toString('base64');
  if (Array.isArray(value)) return value.map(entry => canonical(entry) ?? null);

  if (value && typeof value == 'object') {
    let record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .flatMap(key => {
          let entry =
            key == 'providerOptions'
              ? relevantProviderOptions(record[key] as CallOptions['providerOptions'])
              : record[key];
          return entry === undefined ? [] : [[key, canonical(entry)]];
        })
    );
  }

  return value;
};

export let stableHash = (value: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest('hex');

let containsUrl = (value: unknown): boolean => {
  if (value instanceof URL) return true;
  if (!value || typeof value != 'object' || value instanceof Uint8Array) return false;

  return Object.values(value).some(containsUrl);
};

// A file or image passed by URL can change behind the same URL, so its response is not reusable.
export let isCacheableRequest = (options: CallOptions) => !containsUrl(options.prompt);

export let responseCacheKey = (d: {
  instanceId: string;
  tokenId: string | null;
  requestedModel: string;
  virtualModelVersionId: string | null;
  options: CallOptions;
}) =>
  stableHash({
    version: keyVersion,
    instanceId: d.instanceId,
    tokenId: d.tokenId,
    requestedModel: d.requestedModel,
    virtualModelVersionId: d.virtualModelVersionId,
    options: d.options
  });
