import { createCachedFunction } from '@lowerdeck/cache';
import type { ExternalCursorPageInput } from '@lowerdeck/pagination';
import { db } from '@mtsrc/ai-gateway-db';
import type { ModelListOrder } from '@mtsrc/ai-gateway-spec';
import { env } from '../env';
import { newReleaseBoost } from './defaultRank';
import { routableModelStatuses } from './status';

export type ModelPriceSummary = {
  input: number | null;
  output: number | null;
  provider: string;
};

export type ModelListPrices = Record<string, ModelPriceSummary>;

export type OrderableModel = {
  id: string;
  slug?: string;
  name: string;
  contextTokens: number | null;
  releaseDate: Date | null;
  kind?: string;
  defaultRank?: number;
  lab?: { slug: string } | null;
};

// Requests per model id over the last 30 days.
export type ModelListUsage = Record<string, number>;

let compareRates = (a: number | null, b: number | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b;

let compareSummaries = (a: ModelPriceSummary, b: ModelPriceSummary) =>
  compareRates(a.input, b.input) ||
  compareRates(a.output, b.output) ||
  (a.provider < b.provider ? -1 : a.provider > b.provider ? 1 : 0);

export let textPriceSummary = (
  pricing: { text?: { input: number | null; output: number | null } | null } | null,
  provider: string
): ModelPriceSummary | null => {
  let text = pricing?.text;
  if (!text || (text.input === null && text.output === null)) return null;

  return { input: text.input, output: text.output, provider };
};

// The cheapest by input price, then output price. Input and output always come from the same
// offering, so the pair is a price that one route actually charges.
export let cheapestPrice = <T extends ModelPriceSummary>(prices: (T | null)[]): T | null =>
  prices.reduce<T | null>(
    (cheapest, price) =>
      price && (!cheapest || compareSummaries(price, cheapest) < 0) ? price : cheapest,
    null
  );

// Keyed by model id: the cheapest text price among the model's routable offerings. Cleared with
// the provider model counts when a catalog sync applies.
export let getModelListPrices = createCachedFunction<{}, ModelListPrices>({
  name: 'ai-gateway/model-list-prices',
  redisUrl: env.service.REDIS_URL,
  ttlSeconds: 300,
  getHash: () => 'all',
  provider: async () => {
    let offerings = await db.modelOffering.findMany({
      where: {
        removedAt: null,
        status: { in: routableModelStatuses },
        provider: { removedAt: null },
        model: { removedAt: null, status: { in: routableModelStatuses } }
      },
      select: {
        pricing: true,
        model: { select: { id: true } },
        provider: { select: { slug: true } }
      }
    });

    let prices: ModelListPrices = {};
    for (let offering of offerings) {
      if (!offering.model) continue;

      let cheapest = cheapestPrice([
        prices[offering.model.id] ?? null,
        textPriceSummary(offering.pricing, offering.provider.slug)
      ]);
      if (cheapest) prices[offering.model.id] = cheapest;
    }

    return prices;
  }
});

export let forgetModelListPrices = () => getModelListPrices.clearAndWait({});

let sortValue = (model: OrderableModel, orderBy: ModelListOrder, prices: ModelListPrices) => {
  if (orderBy == 'name') return model.name.toLowerCase();
  if (orderBy == 'context') return model.contextTokens;
  if (orderBy == 'released') return model.releaseDate?.getTime() ?? null;
  if (orderBy == 'input_price') return prices[model.id]?.input ?? null;
  return prices[model.id]?.output ?? null;
};

// Models the instance used come first, most used first. The rest follow by default rank, with
// fresh releases from well-known labs boosted past it. `order: 'asc'` reverses the whole list.
let sortRecommended = <T extends OrderableModel>(
  models: T[],
  d: { order: 'asc' | 'desc'; usage?: ModelListUsage; now?: Date }
) => {
  let now = d.now ?? new Date();
  let direction = d.order == 'asc' ? -1 : 1;

  let keyed = models.map(model => ({
    model,
    requests: d.usage?.[model.id] ?? 0,
    score: (model.defaultRank ?? 0) + newReleaseBoost(model, now)
  }));

  keyed.sort((a, b) => {
    if (a.requests != b.requests) return (b.requests - a.requests) * direction;
    if (a.score != b.score) return (b.score - a.score) * direction;

    return a.model.id < b.model.id ? -1 : a.model.id > b.model.id ? 1 : 0;
  });

  return keyed.map(entry => entry.model);
};

// Models without a value sort last in either direction; ties keep a stable order by id.
export let sortModels = <T extends OrderableModel>(
  models: T[],
  d: {
    orderBy: ModelListOrder;
    order: 'asc' | 'desc';
    prices: ModelListPrices;
    usage?: ModelListUsage;
    now?: Date;
  }
) => {
  if (d.orderBy == 'recommended') return sortRecommended(models, d);

  let direction = d.order == 'asc' ? 1 : -1;
  let keyed = models.map(model => ({ model, value: sortValue(model, d.orderBy, d.prices) }));

  keyed.sort((a, b) => {
    if (a.value === null || b.value === null) {
      if (a.value !== b.value) return a.value === null ? 1 : -1;
    } else if (a.value != b.value) {
      return (a.value < b.value ? -1 : 1) * direction;
    }

    return a.model.id < b.model.id ? -1 : a.model.id > b.model.id ? 1 : 0;
  });

  return keyed.map(entry => entry.model);
};

export let pageOfIds = (ids: string[], page: ExternalCursorPageInput) => {
  let cursorIndex = page.cursor ? ids.indexOf(page.cursor) : -1;

  let start: number;
  let end: number;
  if (page.direction == 'forward') {
    start = cursorIndex + 1;
    end = Math.min(start + page.limit, ids.length);
  } else {
    end = cursorIndex == -1 ? ids.length : cursorIndex;
    start = Math.max(end - page.limit, 0);
  }

  let pageIds = ids.slice(start, end);

  return {
    ids: pageIds,
    nextCursor: end < ids.length ? pageIds[pageIds.length - 1] : undefined,
    prevCursor: start > 0 ? pageIds[0] : undefined
  };
};
