import type {
  DashboardInstanceAiGatewayCustomRulesUpdateBody,
  DashboardInstanceAiGatewayRulesetsGetOutput
} from '@metorial/dashboard-sdk';

export let defaultCacheTtlSeconds = 3600;

export type GatewayRuleset = DashboardInstanceAiGatewayRulesetsGetOutput;

export type RulesetConfig = GatewayRuleset['config'];

export type RulesetConfigBody = DashboardInstanceAiGatewayCustomRulesUpdateBody['config'];

export type PromptCachingAffinity = NonNullable<
  NonNullable<RulesetConfig['promptCaching']>['affinity']
>;

export let responseCacheOf = (config: RulesetConfig | null | undefined) => ({
  enabled: config?.responseCache?.enabled ?? false,
  ttlSeconds: config?.responseCache?.ttlSeconds ?? defaultCacheTtlSeconds,
  scope: config?.responseCache?.scope ?? ('token' as const)
});

export let promptCachingOf = (config: RulesetConfig | null | undefined) => ({
  auto: config?.promptCaching?.mode == 'auto',
  affinity: config?.promptCaching?.affinity ?? ('instance' as PromptCachingAffinity)
});

export let zdrRequiredOf = (config: RulesetConfig | null | undefined) =>
  !!config?.data?.zdr?.required;

export let contentLoggingOf = (config: RulesetConfig | null | undefined) =>
  !!config?.data?.contentLogging?.enabled;

export let toDataBody = (
  config: RulesetConfig | null | undefined,
  values: { zdrRequired: boolean; contentLogging: boolean }
): RulesetConfigBody['data'] => ({
  zdr: {
    required: values.zdrRequired,
    ...(config?.data?.zdr?.enforced ? { enforced: true } : {})
  },
  contentLogging: {
    enabled: values.contentLogging,
    ...(config?.data?.contentLogging?.enforced ? { enforced: true } : {})
  }
});
