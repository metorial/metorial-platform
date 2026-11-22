import type { ProviderMetadata } from 'ai';

let isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value == 'object' && !Array.isArray(value);

export let parseGatewayCostUsd = (
  providerMetadata: ProviderMetadata | undefined
): number | undefined => {
  let gateway = providerMetadata?.gateway;
  if (!isRecord(gateway)) return undefined;

  let cost = gateway.cost;
  let value =
    typeof cost == 'number'
      ? cost
      : typeof cost == 'string' && cost.trim() != ''
        ? Number(cost)
        : Number.NaN;

  return Number.isFinite(value) && value >= 0 ? value : undefined;
};

export let isCompactionBlockMetadata = (providerMetadata: unknown) => {
  if (!isRecord(providerMetadata)) return false;

  let anthropic = providerMetadata.anthropic;
  return isRecord(anthropic) && anthropic.type == 'compaction';
};

export let getCompactionTokens = (providerMetadata: ProviderMetadata | undefined) => {
  let anthropic = providerMetadata?.anthropic;
  let iterations =
    isRecord(anthropic) && Array.isArray(anthropic.iterations) ? anthropic.iterations : [];
  let before: number | undefined;
  let after: number | undefined;

  for (let iteration of iterations) {
    if (!isRecord(iteration) || typeof iteration.inputTokens != 'number') continue;

    if (iteration.type == 'compaction') before ??= iteration.inputTokens;
    if (iteration.type == 'message') after = iteration.inputTokens;
  }

  return { before, after };
};
