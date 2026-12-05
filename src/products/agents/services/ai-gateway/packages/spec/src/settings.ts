import { v, type ValidationTypeValue } from '@lowerdeck/validation';

// Infrastructure choices only. Per-audience behaviour (guardrails, caching, data handling) lives in
// rulesets, starting with the instance's global ruleset.
export let instanceSettingsSchema = v.object({
  contentLogging: v.optional(
    v.object({
      retentionDays: v.optional(
        v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(90)] })
      )
    })
  ),
  metorialModels: v.optional(v.object({ enabled: v.optional(v.boolean()) })),
  fallbacks: v.optional(v.object({ enabled: v.optional(v.boolean()) }))
});

export type InstanceSettings = ValidationTypeValue<typeof instanceSettingsSchema>;

export type CacheScope = 'token' | 'instance';

export type PromptCachingMode = 'off' | 'auto';

export type PromptCacheAffinity = 'instance' | 'token' | 'off';

export let defaultContentRetentionDays = 7;

export let defaultCacheTtlSeconds = 3600;

export let resolveInstanceSettings = (settings: InstanceSettings) => ({
  contentLogging: {
    retentionDays: settings.contentLogging?.retentionDays ?? defaultContentRetentionDays
  },
  metorialModelsEnabled: settings.metorialModels?.enabled ?? true,
  fallbacksEnabled: settings.fallbacks?.enabled ?? true
});

export type ResolvedInstanceSettings = ReturnType<typeof resolveInstanceSettings>;

let withoutUndefined = (value: object) =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));

export let mergeSettings = (
  current: InstanceSettings | undefined,
  changes: InstanceSettings | undefined
): InstanceSettings => {
  let merged = { ...current } as Record<string, object | null | undefined>;

  for (let [key, value] of Object.entries(changes ?? {})) {
    if (value === undefined) continue;
    merged[key] = value === null ? value : { ...merged[key], ...withoutUndefined(value) };
  }

  return merged as InstanceSettings;
};
