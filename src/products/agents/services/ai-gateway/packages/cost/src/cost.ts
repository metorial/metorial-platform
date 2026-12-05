import type {
  CacheWriteRate,
  ContextTier,
  GatewayCost,
  GatewayCostComponent,
  GatewayUsage,
  Pricing,
  PromptCachePricing
} from '@mtsrc/ai-gateway-spec';

let tokensPerPrice = 1_000_000;

let tierFor = (pricing: Pricing, inputTokens: number) => {
  let selected: ContextTier | undefined;

  for (let tier of pricing.contextTiers ?? []) {
    if (
      inputTokens >= tier.minInputTokens &&
      (!selected || tier.minInputTokens > selected.minInputTokens)
    ) {
      selected = tier;
    }
  }

  return selected;
};

let multiplied = (rate: number | null, multiplier: number | undefined) =>
  rate === null || multiplier === undefined ? null : rate * multiplier;

// A rate without a lifetime applies to every write; a lone rate applies to writes whose lifetime
// nobody knows. Anything else is priced from the provider's multipliers or stays unpriced.
let cacheWriteRate = (d: {
  rates: CacheWriteRate[];
  ttl: string | null;
  input: number | null;
  caching: PromptCachePricing | undefined;
}) => {
  let exact =
    d.rates.find(rate => rate.ttl == d.ttl) ?? d.rates.find(rate => rate.ttl === null);
  if (exact) return exact.price;
  if (d.ttl === null && d.rates.length == 1) return d.rates[0]!.price;

  return d.ttl === null ? null : multiplied(d.input, d.caching?.writeMultipliers?.[d.ttl]);
};

// Catalog prices are USD per million tokens. A component with tokens but no known rate makes the
// whole request unpriced rather than silently cheaper.
export let computeCost = (d: {
  pricing: Pricing | null;
  usage: GatewayUsage;
  promptCaching?: PromptCachePricing;
}): GatewayCost => {
  let components: Record<GatewayCostComponent, number> = {
    input: 0,
    cacheRead: 0,
    cacheWrite: 0,
    output: 0,
    reasoning: 0
  };

  let rates = d.pricing?.text;
  if (!d.pricing || !rates) {
    return { currency: 'USD', priced: false, components, totalUsd: 0 };
  }

  let tier = tierFor(d.pricing, d.usage.input.total);

  let input = tier?.input ?? rates.input;
  let output = tier?.output ?? rates.output;
  let cacheRead =
    tier?.cacheRead ?? rates.cacheRead ?? multiplied(input, d.promptCaching?.readMultiplier);
  let reasoning = rates.reasoning ?? output;

  let writeRates = tier?.cacheWrite?.length ? tier.cacheWrite : rates.cacheWrite;
  let defaultWriteTtl = d.promptCaching?.defaultWriteTtl ?? null;

  let unpriced = new Set<GatewayCostComponent>();

  let charge = (component: GatewayCostComponent, tokens: number, rate: number | null) => {
    if (!tokens) return;
    if (rate === null) {
      unpriced.add(component);
      return;
    }

    components[component] += (tokens * rate) / tokensPerPrice;
  };

  charge('input', d.usage.input.noCache, input);
  charge('cacheRead', d.usage.input.cacheRead, cacheRead);
  charge('output', d.usage.output.text, output);
  charge('reasoning', d.usage.output.reasoning, reasoning);

  for (let write of d.usage.input.cacheWrite.byTtl) {
    charge(
      'cacheWrite',
      write.tokens,
      cacheWriteRate({
        rates: writeRates,
        ttl: write.ttl ?? defaultWriteTtl,
        input,
        caching: d.promptCaching
      })
    );
  }

  let totalUsd = Object.values(components).reduce((sum, value) => sum + value, 0);

  return {
    currency: 'USD',
    priced: !unpriced.size,
    components,
    totalUsd,
    ...(unpriced.size ? { unpricedComponents: [...unpriced] } : {})
  };
};
