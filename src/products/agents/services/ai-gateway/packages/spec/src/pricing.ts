import { v } from '@lowerdeck/validation';
import type { Pricing } from '@metorial/model-catalog/src/types';

export type {
  CacheWriteRate,
  ContextTier,
  Pricing,
  TokenRates,
  UnitPrice
} from '@metorial/model-catalog/src/types';

let rate = v.nullable(v.number({ modifiers: [v.minValue(0)] }));

let cacheWriteRates = v.array(
  v.object({
    ttl: v.nullable(v.string()),
    price: v.number({ modifiers: [v.minValue(0)] })
  })
);

let tokenRates = v.nullable(
  v.object({
    input: rate,
    output: rate,
    cacheRead: rate,
    cacheWrite: cacheWriteRates,
    reasoning: rate
  })
);

export let pricingSchema = v.object({
  currency: v.literal('USD'),
  text: tokenRates,
  image: tokenRates,
  audio: tokenRates,
  video: tokenRates,
  contextTiers: v.array(
    v.object({
      minInputTokens: v.number({ modifiers: [v.integer(), v.minValue(0)] }),
      input: rate,
      output: rate,
      cacheRead: rate,
      cacheWrite: cacheWriteRates
    })
  ),
  units: v.array(
    v.object({
      modality: v.enumOf(['text', 'image', 'audio', 'video']),
      direction: v.enumOf(['input', 'output']),
      unit: v.string(),
      price: v.number({ modifiers: [v.minValue(0)] })
    })
  ),
  webSearchPer1k: rate
});

export let connectionPricingOverrideSchema = v.object({
  multiplier: v.optional(v.number({ modifiers: [v.minValue(0), v.maxValue(100)] })),
  models: v.optional(v.record(pricingSchema))
});

export type ConnectionPricingOverride = {
  multiplier?: number;
  models?: Record<string, Pricing>;
};

export let pricingSource = ['offering', 'connection', 'routing_rule'] as const;

export type PricingSource = (typeof pricingSource)[number];

export type ResolvedPricing = {
  pricing: Pricing | null;
  source: PricingSource;
};

// How a provider prices its prompt cache when the catalog doesn't say. `defaultWriteTtl` is the
// lifetime of written tokens the provider reports without one; the multipliers apply to the input
// rate and are only used when the catalog has no cache rate for the offering.
export type PromptCachePricing = {
  defaultWriteTtl: string | null;
  readMultiplier?: number;
  writeMultipliers?: Record<string, number>;
};
