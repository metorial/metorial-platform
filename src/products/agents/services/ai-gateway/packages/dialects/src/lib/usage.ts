import type { GatewayUsage } from '@mtsrc/ai-gateway-spec';
import type { ResponseContext } from './types';

export let costField = (context: ResponseContext, usage: GatewayUsage) => {
  let cost = context.costOf?.(usage) ?? null;
  return cost === null ? {} : { cost };
};

export let cacheWriteTokensFor = (usage: GatewayUsage, ttls: string[]) => {
  let entries = usage.input.cacheWrite.byTtl.filter(
    entry => entry.ttl !== null && ttls.includes(entry.ttl)
  );
  if (!entries.length) return null;

  return Object.fromEntries(
    ttls.map(ttl => [
      ttl,
      entries.filter(entry => entry.ttl == ttl).reduce((sum, entry) => sum + entry.tokens, 0)
    ])
  );
};
