import { formatTtl } from '../caching/cacheStats';
import { guardrailActionLabels } from '../guardrails/labels';
import { piiTypes } from '../guardrails/policy';
import type { RulesetConfig, RulesetConfigBody } from './rulesetConfig';

export type ConfigRuleKind =
  | 'pii'
  | 'secrets'
  | 'blockedTerms'
  | 'responseCache'
  | 'promptCaching'
  | 'zdr'
  | 'contentLogging';

export type ConfigRuleArea = 'guardrails' | 'caching' | 'data';

type GuardrailsBody = NonNullable<RulesetConfigBody['guardrails']>;

type DataBody = NonNullable<RulesetConfigBody['data']>;

export type ConfigRuleValue = {
  pii: NonNullable<GuardrailsBody['pii']>;
  secrets: NonNullable<GuardrailsBody['secrets']>;
  blockedTerms: NonNullable<GuardrailsBody['blockedTerms']>;
  responseCache: NonNullable<RulesetConfigBody['responseCache']>;
  promptCaching: NonNullable<RulesetConfigBody['promptCaching']>;
  zdr: NonNullable<DataBody['zdr']>;
  contentLogging: NonNullable<DataBody['contentLogging']>;
};

export let configRuleKinds: ConfigRuleKind[] = [
  'pii',
  'secrets',
  'blockedTerms',
  'responseCache',
  'promptCaching',
  'zdr',
  'contentLogging'
];

export let configRuleAreas: Record<ConfigRuleKind, ConfigRuleArea> = {
  pii: 'guardrails',
  secrets: 'guardrails',
  blockedTerms: 'guardrails',
  responseCache: 'caching',
  promptCaching: 'caching',
  zdr: 'data',
  contentLogging: 'data'
};

export let configRuleLabels: Record<ConfigRuleKind, string> = {
  pii: 'Personal Data',
  secrets: 'Secrets',
  blockedTerms: 'Custom Terms',
  responseCache: 'Response Cache',
  promptCaching: 'Prompt Caching',
  zdr: 'Zero Data Retention',
  contentLogging: 'Content Logging'
};

export let areaLabels = {
  modelAccess: 'Model Access',
  guardrails: 'Guardrails',
  limits: 'Limits',
  caching: 'Caching',
  data: 'Data Handling'
};

let undef = <T>(value: T | null | undefined) => value ?? undefined;

export let configRuleValue = <K extends ConfigRuleKind>(
  config: RulesetConfig,
  kind: K
): ConfigRuleValue[K] | null => {
  let guardrails = config.guardrails;
  let values: { [Kind in ConfigRuleKind]: ConfigRuleValue[Kind] | null } = {
    pii: guardrails?.pii
      ? {
          enabled: guardrails.pii.enabled,
          enforced: guardrails.pii.enforced,
          input: undef(guardrails.pii.input),
          output: undef(guardrails.pii.output),
          types: undef(guardrails.pii.types)
        }
      : null,
    secrets: guardrails?.secrets
      ? {
          enabled: guardrails.secrets.enabled,
          enforced: guardrails.secrets.enforced,
          input: undef(guardrails.secrets.input),
          output: undef(guardrails.secrets.output)
        }
      : null,
    blockedTerms: guardrails?.blockedTerms
      ? {
          enabled: guardrails.blockedTerms.enabled,
          enforced: guardrails.blockedTerms.enforced,
          input: undef(guardrails.blockedTerms.input),
          output: undef(guardrails.blockedTerms.output),
          terms: guardrails.blockedTerms.terms,
          includeInherited: guardrails.blockedTerms.includeInherited
        }
      : null,
    responseCache: config.responseCache
      ? {
          enabled: config.responseCache.enabled,
          enforced: config.responseCache.enforced,
          ttlSeconds: undef(config.responseCache.ttlSeconds),
          scope: undef(config.responseCache.scope)
        }
      : null,
    promptCaching: config.promptCaching
      ? {
          mode: config.promptCaching.mode,
          enforced: config.promptCaching.enforced,
          affinity: undef(config.promptCaching.affinity)
        }
      : null,
    zdr: config.data?.zdr ?? null,
    contentLogging: config.data?.contentLogging ?? null
  };

  return values[kind] as ConfigRuleValue[K] | null;
};

// Each config section is replaced as a whole on save, so a change to one rule resends the
// other rules of its section unchanged.
export let configRuleBody = <K extends ConfigRuleKind>(
  config: RulesetConfig,
  kind: K,
  value: ConfigRuleValue[K] | null
): RulesetConfigBody => {
  let area = configRuleAreas[kind];

  if (area == 'guardrails') {
    let next = {
      pii: configRuleValue(config, 'pii'),
      secrets: configRuleValue(config, 'secrets'),
      blockedTerms: configRuleValue(config, 'blockedTerms'),
      [kind]: value
    };

    return { guardrails: next.pii || next.secrets || next.blockedTerms ? next : null };
  }

  if (area == 'data') {
    let next = {
      zdr: configRuleValue(config, 'zdr'),
      contentLogging: configRuleValue(config, 'contentLogging'),
      [kind]: value
    };

    return {
      data:
        next.zdr || next.contentLogging
          ? {
              ...(next.zdr ? { zdr: next.zdr } : {}),
              ...(next.contentLogging ? { contentLogging: next.contentLogging } : {})
            }
          : null
    };
  }

  return { [kind]: value };
};

let listPreview = (items: string[], max = 3) =>
  items.length > max
    ? `${items.slice(0, max).join(', ')} +${items.length - max}`
    : items.join(', ');

let guardrailTitle = (
  value: { enabled: boolean; input?: string },
  noun: string,
  fallback: 'block' | 'flag' | 'redact'
) => {
  if (!value.enabled) return `Don't check ${noun}`;

  let action = guardrailActionLabels[(value.input ?? fallback) as 'block'];
  return `${action} ${noun}`;
};

export let describeConfigRule = <K extends ConfigRuleKind>(
  kind: K,
  value: ConfigRuleValue[K]
): { title: string; details: string } => {
  let v = value as any;
  let flagOutput = v.output == 'flag' ? 'Flags responses' : null;

  if (kind == 'pii') {
    let types = (v.types as string[] | undefined)?.length
      ? (v.types as string[]).map(id => piiTypes.find(type => type.id == id)?.label ?? id)
      : ['All types'];

    return {
      title: guardrailTitle(v, 'personal data', 'flag'),
      details: v.enabled ? [listPreview(types), flagOutput].filter(Boolean).join(' · ') : ''
    };
  }

  if (kind == 'secrets') {
    return {
      title: guardrailTitle(v, 'secrets', 'flag'),
      details: v.enabled ? (flagOutput ?? 'Prompts only') : ''
    };
  }

  if (kind == 'blockedTerms') {
    return {
      title: guardrailTitle(v, 'custom terms', 'flag'),
      details: v.enabled
        ? [listPreview(v.terms ?? []) || 'No terms', flagOutput].filter(Boolean).join(' · ')
        : ''
    };
  }

  if (kind == 'responseCache') {
    return v.enabled
      ? {
          title: `Response cache, ${formatTtl(v.ttlSeconds ?? 3600)}`,
          details: v.scope == 'instance' ? 'Shared across tokens' : 'Separate per token'
        }
      : { title: 'Response cache off', details: '' };
  }

  if (kind == 'promptCaching') {
    return {
      title: v.mode == 'auto' ? 'Automatic prompt caching' : 'Automatic prompt caching off',
      details: v.mode == 'auto' ? 'Adds provider cache breakpoints' : ''
    };
  }

  if (kind == 'zdr') {
    return v.required
      ? {
          title: 'Require zero data retention',
          details: 'Only providers with a ZDR agreement'
        }
      : { title: "Don't require zero data retention", details: '' };
  }

  return v.enabled
    ? { title: 'Log prompts and responses', details: 'Full content on request logs' }
    : { title: "Don't log prompts and responses", details: 'Only metadata is logged' };
};
