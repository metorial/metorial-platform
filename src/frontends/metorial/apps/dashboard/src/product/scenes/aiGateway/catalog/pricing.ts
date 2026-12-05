import type { DashboardInstanceAiGatewayProviderConnectionsGetOutput } from '@metorial/dashboard-sdk';
import type { GatewayPricing } from './model';

export type GatewayPricingOverride = NonNullable<
  DashboardInstanceAiGatewayProviderConnectionsGetOutput['pricingOverride']
>;

export type GatewayTextRates = {
  input: number | null;
  cacheRead: number | null;
  output: number | null;
};

export type GatewayRateSource = 'catalog' | 'multiplier' | 'model';

type Maybe<T> = T | null | undefined;

let scale = (value: number | null, factor: number) =>
  value === null ? null : Math.round(value * factor * 1_000_000) / 1_000_000;

export let getTextRates = (
  pricing: Maybe<Pick<GatewayPricing, 'text'>>
): GatewayTextRates => ({
  input: pricing?.text?.input ?? null,
  cacheRead: pricing?.text?.cacheRead ?? null,
  output: pricing?.text?.output ?? null
});

export let getEffectiveTextRates = (
  pricing: Maybe<Pick<GatewayPricing, 'text'>>,
  override: Maybe<GatewayPricingOverride>,
  modelSlug: Maybe<string>
): GatewayTextRates & { source: GatewayRateSource } => {
  let own = modelSlug ? override?.models.find(entry => entry.model == modelSlug) : undefined;
  if (own) return { ...getTextRates(own.pricing), source: 'model' };

  let rates = getTextRates(pricing);
  let multiplier = override?.multiplier;
  if (multiplier === null || multiplier === undefined) return { ...rates, source: 'catalog' };

  return {
    input: scale(rates.input, multiplier),
    cacheRead: scale(rates.cacheRead, multiplier),
    output: scale(rates.output, multiplier),
    source: 'multiplier'
  };
};

let formatMultiplier = (multiplier: number) =>
  `${Number(multiplier.toFixed(4)).toString()}× list price`;

export let describePricingOverride = (override: Maybe<GatewayPricingOverride>) => {
  let modelCount = override?.models.length ?? 0;
  let multiplier = override?.multiplier;
  let models = `${modelCount} model ${modelCount == 1 ? 'price' : 'prices'}`;

  if (modelCount && multiplier != null)
    return `${models}, others ${formatMultiplier(multiplier)}`;
  if (modelCount) return models;
  if (multiplier != null) return formatMultiplier(multiplier);
  return 'List price';
};
