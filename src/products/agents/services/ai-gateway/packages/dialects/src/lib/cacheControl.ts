import type { SharedV4ProviderOptions } from '@ai-sdk/provider';
import { at, optional, readEnum, readObject, type JsonObject } from './read';

export let cacheTtls = ['5m', '1h'] as const;

export let promptCacheRetentions = ['in_memory', '24h'] as const;

export let readCacheControlValue = (value: unknown, path: string) => {
  let cache = readObject(value, path);
  readEnum(cache.type, at(path, 'type'), ['ephemeral']);
  let ttl = optional(cache.ttl, ttl => readEnum(ttl, at(path, 'ttl'), cacheTtls));

  return { type: 'ephemeral' as const, ...(ttl ? { ttl } : {}) };
};

// Breakpoints are Anthropic's prompt caching, so they live under its provider options; every
// other provider ignores the namespace and needs no stripping.
export let readCacheControl = (
  block: JsonObject,
  path: string
): SharedV4ProviderOptions | undefined => {
  if (block.cache_control === undefined || block.cache_control === null) return undefined;

  return {
    anthropic: {
      cacheControl: readCacheControlValue(block.cache_control, at(path, 'cache_control'))
    }
  };
};
