import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import {
  maxBlockedTerms,
  piiTypes,
  type GuardrailCheck,
  type ResolvedGuardrailPolicy
} from './guardrails';
import type { GatewayLimit } from './limits';
import {
  defaultCacheTtlSeconds,
  type CacheScope,
  type PromptCacheAffinity,
  type PromptCachingMode
} from './settings';
import { guardrailActions } from './usage';

export let rulesetKinds = ['global', 'shared', 'custom'] as const;
export let rulesetSubjectKinds = ['consumer_group', 'consumer', 'token'] as const;
export let rulesetTiers = ['token', 'consumer', 'group', 'global'] as const;

export let maxSharedRulesetsPerInstance = 200;
export let maxAssignmentsPerSubject = 50;
export let maxRulesetNameLength = 100;
export let maxRulesetDescriptionLength = 500;
export let rulesetPriorityGap = 1024;

export type RulesetKind = (typeof rulesetKinds)[number];
export type RulesetSubjectKind = (typeof rulesetSubjectKinds)[number];
export type RulesetTier = (typeof rulesetTiers)[number];

let enforced = v.optional(v.boolean());
let inputAction = v.enumOf([...guardrailActions]);
let outputAction = v.optional(v.literal('flag'));

export let piiCheckSchema = v.object({
  input: inputAction,
  output: outputAction,
  types: v.optional(v.array(v.enumOf([...piiTypes]), { modifiers: [v.maxLength(10)] })),
  enforced
});

export let secretsCheckSchema = v.object({
  input: inputAction,
  output: outputAction,
  enforced
});

export let blockedTermsCheckSchema = v.object({
  input: v.enumOf(['block', 'flag']),
  output: outputAction,
  terms: v.array(v.string({ modifiers: [v.minLength(2), v.maxLength(100)] }), {
    modifiers: [v.maxLength(maxBlockedTerms)]
  }),
  includeInherited: v.optional(v.boolean()),
  enforced
});

export let responseCacheRuleSchema = v.object({
  enabled: v.boolean(),
  ttlSeconds: v.optional(
    v.number({ modifiers: [v.integer(), v.minValue(60), v.maxValue(7 * 86_400)] })
  ),
  scope: v.optional(v.enumOf(['token', 'instance'])),
  enforced
});

export let promptCachingRuleSchema = v.object({
  mode: v.enumOf(['off', 'auto']),
  affinity: v.optional(v.enumOf(['instance', 'token', 'off'])),
  enforced
});

export let zdrRuleSchema = v.object({ required: v.boolean(), enforced });

export let contentLoggingRuleSchema = v.object({ enabled: v.boolean(), enforced });

// A missing key means the ruleset has no opinion and a further ruleset decides. For guardrail
// checks `null` means the ruleset turns the check off.
export let rulesetGuardrailsSchema = v.object({
  pii: v.optional(v.nullable(piiCheckSchema)),
  secrets: v.optional(v.nullable(secretsCheckSchema)),
  blockedTerms: v.optional(v.nullable(blockedTermsCheckSchema))
});

export let rulesetDataSchema = v.object({
  zdr: v.optional(zdrRuleSchema),
  contentLogging: v.optional(contentLoggingRuleSchema)
});

export let rulesetConfigSchema = v.object({
  guardrails: v.optional(rulesetGuardrailsSchema),
  responseCache: v.optional(responseCacheRuleSchema),
  promptCaching: v.optional(promptCachingRuleSchema),
  data: v.optional(rulesetDataSchema)
});

// Each section given replaces that section; `null` removes it.
export let rulesetConfigUpdateSchema = v.object({
  guardrails: v.optional(v.nullable(rulesetGuardrailsSchema)),
  responseCache: v.optional(v.nullable(responseCacheRuleSchema)),
  promptCaching: v.optional(v.nullable(promptCachingRuleSchema)),
  data: v.optional(v.nullable(rulesetDataSchema))
});

export type RulesetConfig = ValidationTypeValue<typeof rulesetConfigSchema>;
export type PiiCheckRule = ValidationTypeValue<typeof piiCheckSchema>;
export type SecretsCheckRule = ValidationTypeValue<typeof secretsCheckSchema>;
export type BlockedTermsCheckRule = ValidationTypeValue<typeof blockedTermsCheckSchema>;
export type ResponseCacheRule = ValidationTypeValue<typeof responseCacheRuleSchema>;
export type PromptCachingRule = ValidationTypeValue<typeof promptCachingRuleSchema>;

export let rulesetNameSchema = v.string({
  modifiers: [v.minLength(1), v.maxLength(maxRulesetNameLength)]
});

export let rulesetDescriptionSchema = v.string({
  modifiers: [v.maxLength(maxRulesetDescriptionLength)]
});

export type RulesetUnit =
  | `guardrails.${'pii' | 'secrets' | 'blockedTerms'}`
  | 'responseCache'
  | 'promptCaching'
  | 'data.zdr'
  | 'data.contentLogging';

export let rulesetUnits: RulesetUnit[] = [
  'guardrails.pii',
  'guardrails.secrets',
  'guardrails.blockedTerms',
  'responseCache',
  'promptCaching',
  'data.zdr',
  'data.contentLogging'
];

export let guardrailUnit = (check: GuardrailCheck): RulesetUnit =>
  check == 'blocked_terms' ? 'guardrails.blockedTerms' : `guardrails.${check}`;

// Which rulesets decided a unit: the one whose value applies, plus any enforced rulesets that made
// it stricter. Empty when the built-in default applies.
export type RuleSource = { rulesetId: string; enforced: boolean };

export type RuleSources = Partial<Record<RulesetUnit, RuleSource[]>>;

export type EffectiveRulesetRef = {
  id: string;
  kind: RulesetKind;
  name: string | null;
  tier: RulesetTier;
  revision: number;
};

export type EffectiveModelAccessRef = {
  policyId: string;
  revision: number;
  rulesetId: string;
  tier: RulesetTier;
};

export type LimitCounterScope = 'token' | 'consumer' | 'instance' | 'assignment';

export type EffectiveLimit = GatewayLimit & { rulesetId: string };

export type EffectiveLimitScope = {
  scope: LimitCounterScope;
  scopeId: string;
  limits: EffectiveLimit[];
};

export type EffectiveRules = {
  key: string;
  rulesets: EffectiveRulesetRef[];
  modelAccess: EffectiveModelAccessRef[];
  guardrails: ResolvedGuardrailPolicy | null;
  responseCache: { enabled: boolean; ttlSeconds: number; scope: CacheScope };
  promptCaching: { mode: PromptCachingMode; affinity: PromptCacheAffinity };
  data: { zdrRequired: boolean; contentLogging: boolean };
  limits: EffectiveLimitScope[];
  sources: RuleSources;
};

export let defaultResponseCache: EffectiveRules['responseCache'] = {
  enabled: false,
  ttlSeconds: defaultCacheTtlSeconds,
  scope: 'token'
};

export let defaultPromptCaching: EffectiveRules['promptCaching'] = {
  mode: 'off',
  affinity: 'instance'
};

export let emptyEffectiveRules = (
  overrides: Partial<EffectiveRules> = {}
): EffectiveRules => ({
  key: 'empty',
  rulesets: [],
  modelAccess: [],
  guardrails: null,
  responseCache: defaultResponseCache,
  promptCaching: defaultPromptCaching,
  data: { zdrRequired: false, contentLogging: false },
  limits: [],
  sources: {},
  ...overrides
});
