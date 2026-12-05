import type {
  DashboardInstanceAiGatewayConfigGetOutput,
  DashboardInstanceAiGatewayConfigUpdateBody
} from '@metorial/dashboard-sdk';
import {
  contentLoggingOf,
  type PromptCachingAffinity,
  promptCachingOf,
  type RulesetConfig,
  type RulesetConfigBody,
  toDataBody,
  zdrRequiredOf
} from '../rules/rulesetConfig';

export type GatewayConfig = DashboardInstanceAiGatewayConfigGetOutput;

export type GatewayConfigBody = DashboardInstanceAiGatewayConfigUpdateBody;

export type { PromptCachingAffinity };

export let logRetentionOptions = [7, 30, 90, 180, 400];

export let contentRetentionOptions = [1, 7, 14, 30, 90];

export type GatewaySettingsValues = {
  metorialModels: boolean;
  fallbacks: boolean;
  zeroDataRetention: boolean;
  promptCachingAuto: boolean;
  promptCachingAffinity: PromptCachingAffinity;
  logRetentionDays: number;
  contentLogging: boolean;
  contentRetentionDays: number;
};

export let configToSettingsValues = (
  config: GatewayConfig,
  rules: RulesetConfig | null
): GatewaySettingsValues => ({
  metorialModels: config.settings.metorialModels.enabled,
  fallbacks: config.settings.fallbacks.enabled,
  zeroDataRetention: zdrRequiredOf(rules),
  promptCachingAuto: promptCachingOf(rules).auto,
  promptCachingAffinity: promptCachingOf(rules).affinity,
  logRetentionDays: config.logRetentionDays,
  contentLogging: contentLoggingOf(rules),
  contentRetentionDays: config.settings.contentLogging.retentionDays
});

export let toSettingsUpdateBody = (
  initial: GatewaySettingsValues,
  values: GatewaySettingsValues
): GatewayConfigBody => {
  let settings: NonNullable<GatewayConfigBody['settings']> = {};
  let body: GatewayConfigBody = {};

  if (values.metorialModels != initial.metorialModels) {
    settings.metorialModels = { enabled: values.metorialModels };
  }
  if (values.fallbacks != initial.fallbacks) {
    settings.fallbacks = { enabled: values.fallbacks };
  }
  if (values.contentRetentionDays != initial.contentRetentionDays) {
    settings.contentLogging = { retentionDays: values.contentRetentionDays };
  }

  if (Object.keys(settings).length) body.settings = settings;
  if (values.logRetentionDays != initial.logRetentionDays) {
    body.logRetentionDays = values.logRetentionDays;
  }

  return body;
};

export let toGlobalRulesBody = (
  rules: RulesetConfig | null,
  initial: GatewaySettingsValues,
  values: GatewaySettingsValues
): RulesetConfigBody | null => {
  let body: RulesetConfigBody = {};

  if (
    values.zeroDataRetention != initial.zeroDataRetention ||
    values.contentLogging != initial.contentLogging
  ) {
    body.data = toDataBody(rules, {
      zdrRequired: values.zeroDataRetention,
      contentLogging: values.contentLogging
    });
  }

  if (
    values.promptCachingAuto != initial.promptCachingAuto ||
    values.promptCachingAffinity != initial.promptCachingAffinity
  ) {
    body.promptCaching = {
      mode: values.promptCachingAuto ? 'auto' : 'off',
      affinity: values.promptCachingAffinity,
      ...(rules?.promptCaching?.enforced ? { enforced: true } : {})
    };
  }

  return Object.keys(body).length ? body : null;
};

export let getLoweredRetentions = (
  initial: GatewaySettingsValues,
  values: GatewaySettingsValues
) => {
  let lowered: { label: string; from: number; to: number }[] = [];

  if (values.logRetentionDays < initial.logRetentionDays) {
    lowered.push({
      label: 'Request logs',
      from: initial.logRetentionDays,
      to: values.logRetentionDays
    });
  }

  if (
    initial.contentLogging &&
    values.contentLogging &&
    values.contentRetentionDays < initial.contentRetentionDays
  ) {
    lowered.push({
      label: 'Prompts and responses',
      from: initial.contentRetentionDays,
      to: values.contentRetentionDays
    });
  }

  return lowered;
};

export let formatDays = (days: number) => `${days} ${days == 1 ? 'day' : 'days'}`;

export let retentionItems = (options: number[], current: number) =>
  [...new Set([...options, current])]
    .sort((a, b) => a - b)
    .map(days => ({ id: String(days), label: formatDays(days) }));
