import type {
  DashboardInstanceAiGatewayConfigGetOutput,
  DashboardInstanceAiGatewayConfigUpdateBody
} from '@metorial/dashboard-sdk';

export type GatewayConfig = DashboardInstanceAiGatewayConfigGetOutput;

export type GatewayConfigBody = DashboardInstanceAiGatewayConfigUpdateBody;

export type PromptCachingAffinity = GatewayConfig['settings']['promptCaching']['affinity'];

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

export let configToSettingsValues = (config: GatewayConfig): GatewaySettingsValues => ({
  metorialModels: config.settings.metorialModels.enabled,
  fallbacks: config.settings.fallbacks.enabled,
  zeroDataRetention: config.settings.zeroDataRetention.required,
  promptCachingAuto: config.settings.promptCaching.mode == 'auto',
  promptCachingAffinity: config.settings.promptCaching.affinity,
  logRetentionDays: config.logRetentionDays,
  contentLogging: config.settings.contentLogging.enabled,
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
  if (values.zeroDataRetention != initial.zeroDataRetention) {
    settings.zeroDataRetention = { required: values.zeroDataRetention };
  }

  if (
    values.promptCachingAuto != initial.promptCachingAuto ||
    values.promptCachingAffinity != initial.promptCachingAffinity
  ) {
    settings.promptCaching = {
      mode: values.promptCachingAuto ? 'auto' : 'off',
      affinity: values.promptCachingAffinity
    };
  }

  if (
    values.contentLogging != initial.contentLogging ||
    values.contentRetentionDays != initial.contentRetentionDays
  ) {
    settings.contentLogging = {
      enabled: values.contentLogging,
      retentionDays: values.contentRetentionDays
    };
  }

  if (Object.keys(settings).length) body.settings = settings;
  if (values.logRetentionDays != initial.logRetentionDays) {
    body.logRetentionDays = values.logRetentionDays;
  }

  return body;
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
