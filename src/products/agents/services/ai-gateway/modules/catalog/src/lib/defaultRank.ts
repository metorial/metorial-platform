import type { ModelStatus } from '@mtsrc/ai-gateway-db';

let dayMs = 24 * 60 * 60 * 1000;

let config = {
  labBoost: {
    openai: 1000,
    anthropic: 1000,
    google: 600,
    xai: 600,
    zai: 400,
    'z-ai': 400,
    deepseek: 400
  } as Record<string, number>,

  // Labs whose fresh releases people look for right away, on top of those with a labBoost.
  newReleaseLabs: ['meta', 'meta-llama', 'mistral', 'qwen', 'moonshotai'],
  newReleaseWindowDays: 5,
  newReleaseBoost: 2500,
  variantNewReleaseBoost: 250,

  variantPenalty: -400,
  variantTokens: [
    'healthcare',
    'medical',
    'cyber',
    'fast',
    'codex',
    'search',
    'deep',
    'research',
    'realtime',
    'audio',
    'transcribe',
    'tts',
    'safeguard',
    'finance',
    'legal'
  ],

  recencyMax: 250,
  recencyHalfLifeDays: 180,
  familyLatest: 150,

  status: { preview: -50, active: 0, deprecated: -400, retired: -1000 } as Record<
    ModelStatus,
    number
  >,
  nonChatKind: -300,
  reasoning: 10,
  tools: 10
};

export type RankableModel = {
  slug: string;
  familySlug: string | null;
  kind: string;
  status: ModelStatus;
  releaseDate: Date | null;
  capabilities: unknown;
  lab: { slug: string };
};

// Specialised or modified versions of a flagship (healthcare, cyber, fast, ...) are not what most
// people are looking for, so they neither lead their family nor get the full new-release boost.
export let isVariantSlug = (slug: string) =>
  slug.split(/[-/._:]/).some(token => config.variantTokens.includes(token.toLowerCase()));

let hasCapability = (capabilities: unknown, key: string) =>
  !!capabilities && typeof capabilities == 'object' && !!(capabilities as any)[key];

let isNewestIn = (groups: Map<string, number>, key: string, time: number | null) =>
  time !== null && groups.get(key) === time;

// Generation recency is measured against the lab's own newest release, so a lab that has not
// shipped in a while is not pushed down and ranks stay the same between syncs.
export let computeDefaultRanks = (models: RankableModel[]) => {
  let labNewest = new Map<string, number>();
  let familyNewest = new Map<string, number>();

  for (let model of models) {
    let time = model.releaseDate?.getTime();
    if (time === undefined || isVariantSlug(model.slug)) continue;

    labNewest.set(model.lab.slug, Math.max(labNewest.get(model.lab.slug) ?? time, time));

    if (model.familySlug) {
      let key = `${model.lab.slug}/${model.familySlug}`;
      familyNewest.set(key, Math.max(familyNewest.get(key) ?? time, time));
    }
  }

  let ranks = new Map<string, number>();

  for (let model of models) {
    let time = model.releaseDate?.getTime() ?? null;
    let newest = labNewest.get(model.lab.slug);

    let recency =
      time !== null && newest !== undefined
        ? config.recencyMax *
          Math.pow(0.5, (newest - time) / dayMs / config.recencyHalfLifeDays)
        : 0;

    let variant = isVariantSlug(model.slug);
    let familyKey =
      model.familySlug && !variant ? `${model.lab.slug}/${model.familySlug}` : null;
    let rank =
      (config.labBoost[model.lab.slug] ?? 0) +
      recency +
      (familyKey && isNewestIn(familyNewest, familyKey, time) ? config.familyLatest : 0) +
      (variant ? config.variantPenalty : 0) +
      config.status[model.status] +
      (model.kind == 'chat' ? 0 : config.nonChatKind) +
      (hasCapability(model.capabilities, 'reasoning') ? config.reasoning : 0) +
      (hasCapability(model.capabilities, 'tools') ? config.tools : 0);

    ranks.set(model.slug, Math.round(rank));
  }

  return ranks;
};

// Applied when listing rather than stored, so the boost ends on its own after the window
// without a catalog sync having to happen in time.
export let newReleaseBoost = (
  model: {
    slug?: string;
    kind?: string;
    releaseDate: Date | null;
    lab?: { slug: string } | null;
  },
  now: Date = new Date()
) => {
  let labSlug = model.lab?.slug;
  if (!labSlug || !model.releaseDate || model.kind != 'chat') return 0;
  if (config.labBoost[labSlug] === undefined && !config.newReleaseLabs.includes(labSlug))
    return 0;

  let ageDays = (now.getTime() - model.releaseDate.getTime()) / dayMs;

  if (ageDays < -2 || ageDays >= config.newReleaseWindowDays) return 0;

  return model.slug && isVariantSlug(model.slug)
    ? config.variantNewReleaseBoost
    : config.newReleaseBoost;
};
