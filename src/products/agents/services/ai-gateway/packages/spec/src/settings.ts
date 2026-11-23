import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import { guardrailPolicySchema } from './guardrails';

export let instanceSettingsSchema = v.object({
  contentLogging: v.optional(
    v.object({
      enabled: v.optional(v.boolean()),
      retentionDays: v.optional(
        v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(90)] })
      )
    })
  ),
  metorialModels: v.optional(v.object({ enabled: v.optional(v.boolean()) })),
  fallbacks: v.optional(v.object({ enabled: v.optional(v.boolean()) })),
  zeroDataRetention: v.optional(v.object({ required: v.optional(v.boolean()) })),
  caching: v.optional(
    v.object({
      enabled: v.optional(v.boolean()),
      ttlSeconds: v.optional(
        v.number({ modifiers: [v.integer(), v.minValue(60), v.maxValue(7 * 86_400)] })
      ),
      scope: v.optional(v.enumOf(['token', 'instance']))
    })
  ),
  promptCaching: v.optional(
    v.object({
      mode: v.optional(v.enumOf(['off', 'auto'])),
      affinity: v.optional(v.enumOf(['instance', 'token', 'off']))
    })
  ),
  guardrails: v.optional(v.nullable(guardrailPolicySchema))
});

export type InstanceSettings = ValidationTypeValue<typeof instanceSettingsSchema>;

export type CacheScope = 'token' | 'instance';

export type PromptCachingMode = 'off' | 'auto';

export type PromptCacheAffinity = 'instance' | 'token' | 'off';

export let defaultContentRetentionDays = 7;

export let defaultCacheTtlSeconds = 3600;

export let resolveInstanceSettings = (settings: InstanceSettings) => ({
  contentLogging: {
    enabled: settings.contentLogging?.enabled ?? false,
    retentionDays: settings.contentLogging?.retentionDays ?? defaultContentRetentionDays
  },
  metorialModelsEnabled: settings.metorialModels?.enabled ?? true,
  fallbacksEnabled: settings.fallbacks?.enabled ?? true,
  zdrRequired: settings.zeroDataRetention?.required ?? false,
  caching: {
    enabled: settings.caching?.enabled ?? false,
    ttlSeconds: settings.caching?.ttlSeconds ?? defaultCacheTtlSeconds,
    scope: settings.caching?.scope ?? ('token' as CacheScope)
  },
  promptCaching: {
    mode: settings.promptCaching?.mode ?? ('off' as PromptCachingMode),
    affinity: settings.promptCaching?.affinity ?? ('instance' as PromptCacheAffinity)
  },
  guardrails: settings.guardrails ?? null
});

export type ResolvedInstanceSettings = ReturnType<typeof resolveInstanceSettings>;

let withoutUndefined = (value: object) =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));

// Replaced as a whole instead of merged field by field: a guardrail policy is edited and shown as
// one unit, and `null` clears it.
let wholeSettings = new Set(['guardrails']);

export let mergeSettings = (
  current: InstanceSettings | undefined,
  changes: InstanceSettings | undefined
): InstanceSettings => {
  let merged = { ...current } as Record<string, object | null | undefined>;

  for (let [key, value] of Object.entries(changes ?? {})) {
    if (value === undefined) continue;
    merged[key] =
      wholeSettings.has(key) || value === null
        ? value
        : { ...merged[key], ...withoutUndefined(value) };
  }

  return merged as InstanceSettings;
};
