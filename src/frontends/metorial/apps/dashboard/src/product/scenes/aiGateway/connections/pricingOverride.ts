import type { DashboardInstanceAiGatewayProviderConnectionsUpdateBody } from '@metorial/dashboard-sdk';
import type { GatewayPricingOverride } from '../catalog/pricing';

export type PricingMode = 'list' | 'multiplier' | 'models';

export type PricingOverrideBody = NonNullable<
  DashboardInstanceAiGatewayProviderConnectionsUpdateBody['pricingOverride']
>;

export type ModelPricingBody = NonNullable<PricingOverrideBody['models']>[number]['pricing'];

export type ModelPriceDraft = {
  key: string;
  model: string | null;
  input: number | null;
  cacheRead: number | null;
  output: number | null;
  pricing: ModelPricingBody | null;
};

export type PricingDraft = {
  mode: PricingMode;
  multiplier: number | null;
  othersMultiplier: number | null;
  rows: ModelPriceDraft[];
};

type OverrideInput = GatewayPricingOverride | PricingOverrideBody | null | undefined;

export let maxMultiplier = 100;

let rowCounter = 0;

let nextRowKey = () => `row_${++rowCounter}`;

export let emptyModelPrice = (): ModelPriceDraft => ({
  key: nextRowKey(),
  model: null,
  input: null,
  cacheRead: null,
  output: null,
  pricing: null
});

export let getPricingMode = (override: OverrideInput): PricingMode => {
  if (!override) return 'list';
  if (override.models?.length) return 'models';
  if (override.multiplier !== null && override.multiplier !== undefined) return 'multiplier';
  return 'list';
};

let toModelPriceDraft = (entry: {
  model: string;
  pricing: ModelPricingBody & { conditions?: unknown };
}): ModelPriceDraft => {
  let { conditions: _conditions, ...pricing } = entry.pricing;

  return {
    key: nextRowKey(),
    model: entry.model,
    input: pricing.text?.input ?? null,
    cacheRead: pricing.text?.cacheRead ?? null,
    output: pricing.text?.output ?? null,
    pricing
  };
};

export let toPricingDraft = (override: OverrideInput): PricingDraft => {
  let mode = getPricingMode(override);
  let multiplier = override?.multiplier ?? null;

  return {
    mode,
    multiplier: mode == 'multiplier' ? multiplier : null,
    othersMultiplier: mode == 'models' ? multiplier : null,
    rows: (override?.models ?? []).map(toModelPriceDraft)
  };
};

let toModelPricingBody = (row: ModelPriceDraft): ModelPricingBody => ({
  ...row.pricing,
  currency: 'USD',
  text: {
    ...row.pricing?.text,
    input: row.input,
    output: row.output,
    cacheRead: row.cacheRead
  }
});

export let toPricingOverrideBody = (draft: PricingDraft): PricingOverrideBody | null => {
  if (draft.mode == 'list') return null;
  if (draft.mode == 'multiplier') return { multiplier: draft.multiplier ?? 1 };

  let models = draft.rows
    .filter(row => row.model)
    .map(row => ({ model: row.model!, pricing: toModelPricingBody(row) }));

  return draft.othersMultiplier === null
    ? { models }
    : { multiplier: draft.othersMultiplier, models };
};

export let getTakenModels = (rows: ModelPriceDraft[], exceptKey: string) =>
  new Set(rows.filter(row => row.key != exceptKey && row.model).map(row => row.model!));

let isValidMultiplier = (value: number | null) =>
  value !== null && value >= 0 && value <= maxMultiplier;

export let getPricingDraftErrors = (draft: PricingDraft) => {
  let errors: string[] = [];

  if (draft.mode == 'multiplier' && !isValidMultiplier(draft.multiplier)) {
    errors.push(`Set a multiplier between 0 and ${maxMultiplier}.`);
  }

  if (draft.mode == 'models') {
    if (!draft.rows.length) errors.push('Add at least one model price.');
    if (draft.rows.some(row => !row.model)) errors.push('Choose a model for every price.');

    let models = draft.rows.map(row => row.model).filter(Boolean);
    if (new Set(models).size != models.length)
      errors.push('Each model can only have one price.');

    if (draft.rows.some(row => row.input === null && row.output === null)) {
      errors.push('Set an input or output price for every model.');
    }

    if (draft.othersMultiplier !== null && !isValidMultiplier(draft.othersMultiplier)) {
      errors.push(`Set a multiplier between 0 and ${maxMultiplier} for other models.`);
    }
  }

  return errors;
};

export let parsePricingOverrideJson = (
  json: string
): { override: PricingOverrideBody | null } | { error: string } => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { error: 'This is not valid JSON.' };
  }

  if (parsed === null) return { override: null };
  if (typeof parsed != 'object' || Array.isArray(parsed)) {
    return { error: 'Expected an object with `multiplier` and `models`, or null.' };
  }

  let { multiplier, models } = parsed as { multiplier?: unknown; models?: unknown };

  if (multiplier !== undefined && multiplier !== null && typeof multiplier != 'number') {
    return { error: '`multiplier` must be a number.' };
  }

  if (models !== undefined && !Array.isArray(models)) {
    return { error: '`models` must be a list of `{ "model", "pricing" }` entries.' };
  }

  let seen = new Set<string>();

  for (let entry of (models ?? []) as unknown[]) {
    let { model, pricing } = (entry ?? {}) as { model?: unknown; pricing?: unknown };

    if (typeof model != 'string' || !model) {
      return { error: 'Every entry in `models` needs a `model` slug.' };
    }
    if (seen.has(model)) return { error: `${model} is listed more than once.` };
    seen.add(model);

    if (
      !pricing ||
      typeof pricing != 'object' ||
      (pricing as { currency?: unknown }).currency != 'USD'
    ) {
      return { error: `The price for ${model} needs \`"currency": "USD"\`.` };
    }
  }

  return {
    override: {
      ...(typeof multiplier == 'number' ? { multiplier } : {}),
      ...(models ? { models: models as NonNullable<PricingOverrideBody['models']> } : {})
    }
  };
};
