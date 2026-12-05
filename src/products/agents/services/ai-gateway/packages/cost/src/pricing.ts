import type {
  CacheWriteRate,
  ConnectionPricingOverride,
  Pricing,
  TokenRates
} from '@mtsrc/ai-gateway-spec';

let scaleRate = (rate: number | null, multiplier: number) =>
  rate === null ? null : rate * multiplier;

let scaleCacheWrites = (rates: CacheWriteRate[], multiplier: number) =>
  rates.map(rate => ({ ...rate, price: rate.price * multiplier }));

let scaleTokenRates = (rates: TokenRates, multiplier: number): TokenRates => ({
  input: scaleRate(rates.input, multiplier),
  output: scaleRate(rates.output, multiplier),
  cacheRead: scaleRate(rates.cacheRead, multiplier),
  cacheWrite: scaleCacheWrites(rates.cacheWrite, multiplier),
  reasoning: scaleRate(rates.reasoning, multiplier)
});

let scaleModality = (rates: TokenRates | null, multiplier: number) =>
  rates ? scaleTokenRates(rates, multiplier) : null;

export let scalePricing = (pricing: Pricing, multiplier: number): Pricing => ({
  ...pricing,
  text: scaleModality(pricing.text, multiplier),
  image: scaleModality(pricing.image, multiplier),
  audio: scaleModality(pricing.audio, multiplier),
  video: scaleModality(pricing.video, multiplier),
  contextTiers: (pricing.contextTiers ?? []).map(tier => ({
    ...tier,
    input: scaleRate(tier.input, multiplier),
    output: scaleRate(tier.output, multiplier),
    cacheRead: scaleRate(tier.cacheRead, multiplier),
    cacheWrite: scaleCacheWrites(tier.cacheWrite ?? [], multiplier)
  })),
  units: (pricing.units ?? []).map(unit => ({ ...unit, price: unit.price * multiplier })),
  webSearchPer1k: scaleRate(pricing.webSearchPer1k, multiplier),
  conditions: pricing.conditions?.map(condition => ({
    ...condition,
    rates: scaleTokenRates(condition.rates, multiplier)
  }))
});

// An override that only sets input and output would otherwise leave cached tokens unpriced. The
// missing cache rates keep the offering's ratio to its input price, so a discounted override
// discounts its cache rates by the same factor.
export let withBaseCacheRates = (override: Pricing, base: Pricing | null): Pricing => {
  let rates = override.text;
  let baseRates = base?.text;
  if (!rates || !baseRates || rates.input === null || !baseRates.input) return override;

  let ratio = rates.input / baseRates.input;

  return {
    ...override,
    text: {
      ...rates,
      cacheRead: rates.cacheRead ?? scaleRate(baseRates.cacheRead, ratio),
      cacheWrite: rates.cacheWrite.length
        ? rates.cacheWrite
        : scaleCacheWrites(baseRates.cacheWrite, ratio)
    }
  };
};

// An exact model price replaces the catalog price outright; the multiplier only scales catalog
// prices, so it never applies on top of an exact price.
export let applyConnectionPricing = (d: {
  override: ConnectionPricingOverride | null;
  modelSlug: string;
  pricing: Pricing | null;
}) => {
  let exact = d.override?.models?.[d.modelSlug];
  if (exact) return { pricing: withBaseCacheRates(exact, d.pricing), overridden: true };

  let multiplier = d.override?.multiplier;
  if (multiplier !== undefined && d.pricing) {
    return { pricing: scalePricing(d.pricing, multiplier), overridden: true };
  }

  return { pricing: d.pricing, overridden: false };
};
