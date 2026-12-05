import type { CacheWriteTokens, GatewayUsage } from '@mtsrc/ai-gateway-spec';

export type ReportedUsage = {
  inputTokens: {
    total: number | undefined;
    noCache: number | undefined;
    cacheRead: number | undefined;
    cacheWrite: number | undefined;
  };
  outputTokens: {
    total: number | undefined;
    text: number | undefined;
    reasoning: number | undefined;
  };
  raw?: unknown;
};

// Where providers put the lifetime split of cache writes in their raw usage: Anthropic's
// `cache_creation` and OpenAI Responses' `cache_write_tokens_details`. The labels are the
// catalog's TTL strings, so pricing matches them directly.
let reportedWriteTtls: { ttl: string; path: string[] }[] = [
  { ttl: '5m', path: ['cache_creation', 'ephemeral_5m_input_tokens'] },
  { ttl: '1h', path: ['cache_creation', 'ephemeral_1h_input_tokens'] },
  {
    ttl: '30m',
    path: ['input_tokens_details', 'cache_write_tokens_details', 'ttl_30m_tokens']
  },
  {
    ttl: '12h',
    path: ['input_tokens_details', 'cache_write_tokens_details', 'ttl_12h_tokens']
  }
];

let count = (value: unknown) =>
  typeof value == 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;

let readPath = (value: unknown, path: string[]) =>
  path.reduce<unknown>(
    (current, key) =>
      current && typeof current == 'object' && !Array.isArray(current)
        ? (current as Record<string, unknown>)[key]
        : undefined,
    value
  );

// Attributed tokens never exceed the reported total; whatever the raw usage doesn't attribute
// stays in a `ttl: null` entry, so the entries always sum to `total`.
export let cacheWritesFromRaw = (raw: unknown, total: number): CacheWriteTokens[] => {
  let byTtl: CacheWriteTokens[] = [];
  let remaining = total;

  for (let { ttl, path } of reportedWriteTtls) {
    let tokens = Math.min(count(readPath(raw, path)), remaining);
    if (!tokens) continue;

    byTtl.push({ ttl, tokens });
    remaining -= tokens;
  }

  if (remaining > 0) byTtl.push({ ttl: null, tokens: remaining });
  return byTtl;
};

// Providers report partial usage: some send only totals, some only the split. Missing parts are
// derived from the others so that total == noCache + cacheRead + cacheWrite (and text +
// reasoning for output) always holds.
export let normalizeUsage = (usage: ReportedUsage): GatewayUsage => {
  let cacheRead = count(usage.inputTokens.cacheRead);
  let cacheWrite = count(usage.inputTokens.cacheWrite);
  let noCache =
    usage.inputTokens.noCache !== undefined
      ? count(usage.inputTokens.noCache)
      : Math.max(0, count(usage.inputTokens.total) - cacheRead - cacheWrite);

  let reasoning = count(usage.outputTokens.reasoning);
  let text =
    usage.outputTokens.text !== undefined
      ? count(usage.outputTokens.text)
      : Math.max(0, count(usage.outputTokens.total) - reasoning);

  return {
    input: {
      total: noCache + cacheRead + cacheWrite,
      noCache,
      cacheRead,
      cacheWrite: { total: cacheWrite, byTtl: cacheWritesFromRaw(usage.raw, cacheWrite) }
    },
    output: { total: text + reasoning, text, reasoning }
  };
};
