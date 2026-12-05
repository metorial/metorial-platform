import { isGuardrailPolicyEmpty } from '@mtsrc/ai-gateway-guardrails';
import {
  defaultPromptCaching,
  defaultResponseCache,
  type BlockedTermsCheckRule,
  type EffectiveLimit,
  type EffectiveLimitScope,
  type EffectiveRules,
  type GatewayLimit,
  type GuardrailAction,
  type GuardrailPolicy,
  type LimitCounterScope,
  type RuleSource,
  type RuleSources,
  type RulesetUnit
} from '@mtsrc/ai-gateway-spec';
import { createHash } from 'node:crypto';
import { canEnforce, type ChainEntry } from './chain';

type Enforceable = { enforced?: boolean };

type Found<T> = { entry: ChainEntry; value: T };

let actionStrength: Record<GuardrailAction | 'off', number> = {
  off: 0,
  flag: 1,
  redact: 2,
  block: 3
};

let stricter = <A extends GuardrailAction>(a: A | undefined, b: A | undefined) =>
  actionStrength[a ?? 'off'] >= actionStrength[b ?? 'off'] ? a : b;

let hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('base64url');

let source = (entry: ChainEntry, enforced = false): RuleSource => ({
  rulesetId: entry.id,
  enforced
});

let collect = <T>(chain: ChainEntry[], pick: (entry: ChainEntry) => T | undefined) =>
  chain.flatMap(entry => {
    let value = pick(entry);
    return value === undefined ? [] : [{ entry, value } as Found<T>];
  });

let closest = <T>(chain: ChainEntry[], pick: (entry: ChainEntry) => T | undefined) =>
  collect(chain, pick)[0];

let enforcedValues = <T extends Enforceable>(
  chain: ChainEntry[],
  pick: (entry: ChainEntry) => T | null | undefined
) =>
  collect(chain, entry => {
    let value = pick(entry);
    return value?.enforced && canEnforce(entry) ? value : undefined;
  });

// Caching settings have no "stricter" value, so the closest enforced value wins over any closer
// value that isn't enforced.
let resolveLocked = <T extends Enforceable>(
  chain: ChainEntry[],
  pick: (entry: ChainEntry) => T | undefined
) => {
  let enforced = enforcedValues(chain, pick)[0];
  if (enforced) return { value: enforced.value, sources: [source(enforced.entry, true)] };

  let found = closest(chain, pick);
  if (found) return { value: found.value, sources: [source(found.entry)] };

  return { value: undefined, sources: [] };
};

// Enforced values beat everything else; when several are enforced, `strict` picks the result.
let resolveStrictFlag = <T extends Enforceable>(
  chain: ChainEntry[],
  pick: (entry: ChainEntry) => T | undefined,
  read: (value: T) => boolean,
  strict: (values: boolean[]) => boolean
) => {
  let enforced = enforcedValues(chain, pick);
  if (enforced.length) {
    return {
      value: strict(enforced.map(found => read(found.value))),
      sources: enforced.map(found => source(found.entry, true))
    };
  }

  let found = closest(chain, pick);
  if (found) return { value: read(found.value), sources: [source(found.entry)] };

  return { value: false, sources: [] };
};

let withFloors = <T extends Enforceable>(
  resolved: Found<T | null> | undefined,
  floors: Found<T>[]
) => {
  let sources = resolved ? [source(resolved.entry)] : [];
  for (let floor of floors) {
    if (floor.entry.id != resolved?.entry.id) sources.push(source(floor.entry, true));
  }

  return sources;
};

let resolvePii = (chain: ChainEntry[]) => {
  let pick = (entry: ChainEntry) => entry.config.guardrails?.pii;
  let resolved = closest(chain, pick);
  let floors = enforcedValues(chain, pick);
  let parts = [resolved?.value ?? null, ...floors.map(floor => floor.value)].filter(
    part => !!part
  );

  if (!parts.length) return { check: undefined, sources: withFloors(resolved, floors) };

  let input = parts.map(part => part.input).reduce((a, b) => stricter(a, b)!);
  let output = parts.some(part => part.output) ? ('flag' as const) : undefined;
  let types = parts.some(part => !part.types)
    ? undefined
    : [...new Set(parts.flatMap(part => part.types!))];

  return {
    check: { input, ...(output ? { output } : {}), ...(types ? { types } : {}) },
    sources: withFloors(resolved, floors)
  };
};

let resolveSecrets = (chain: ChainEntry[]) => {
  let pick = (entry: ChainEntry) => entry.config.guardrails?.secrets;
  let resolved = closest(chain, pick);
  let floors = enforcedValues(chain, pick);
  let parts = [resolved?.value ?? null, ...floors.map(floor => floor.value)].filter(
    part => !!part
  );

  if (!parts.length) return { check: undefined, sources: withFloors(resolved, floors) };

  let input = parts.map(part => part.input).reduce((a, b) => stricter(a, b)!);
  let output = parts.some(part => part.output) ? ('flag' as const) : undefined;

  return {
    check: { input, ...(output ? { output } : {}) },
    sources: withFloors(resolved, floors)
  };
};

// The deciding ruleset's terms, plus the terms of further rulesets for as long as each one
// includes inherited terms. Enforced term lists always apply.
let resolveBlockedTerms = (chain: ChainEntry[]) => {
  let pick = (entry: ChainEntry) => entry.config.guardrails?.blockedTerms;
  let found = collect(chain, pick);
  let floors = enforcedValues(chain, pick);

  let inherited: Found<BlockedTermsCheckRule>[] = [];
  for (let item of found) {
    if (!item.value) break;
    inherited.push({ entry: item.entry, value: item.value });
    if (item.value.includeInherited === false) break;
  }

  let inheritedIds = new Set(inherited.map(item => item.entry.id));
  let extraFloors = floors.filter(floor => !inheritedIds.has(floor.entry.id));
  let parts = [...inherited, ...extraFloors].map(item => item.value);
  let terms = [...new Set(parts.flatMap(part => part.terms))];

  let sources = [
    ...inherited.map(item => source(item.entry)),
    ...extraFloors.map(floor => source(floor.entry, true))
  ];
  if (!inherited.length && found[0]) sources.unshift(source(found[0].entry));

  if (!terms.length) return { check: undefined, sources };

  let input = parts.map(part => part.input).reduce((a, b) => stricter(a, b)!);
  let output = parts.some(part => part.output) ? ('flag' as const) : undefined;

  return { check: { input, ...(output ? { output } : {}), terms }, sources };
};

let resolveGuardrails = (chain: ChainEntry[]) => {
  let pii = resolvePii(chain);
  let secrets = resolveSecrets(chain);
  let blockedTerms = resolveBlockedTerms(chain);

  let policy: GuardrailPolicy = {
    ...(pii.check ? { pii: pii.check } : {}),
    ...(secrets.check ? { secrets: secrets.check } : {}),
    ...(blockedTerms.check ? { blockedTerms: blockedTerms.check } : {})
  };

  return {
    resolved: isGuardrailPolicyEmpty(policy) ? null : { key: hash(policy), policy },
    sources: {
      'guardrails.pii': pii.sources,
      'guardrails.secrets': secrets.sources,
      'guardrails.blockedTerms': blockedTerms.sources
    }
  };
};

export type LimitScopeIds = {
  instanceId: string;
  tokenId: string;
  consumerScopeId: string | null;
};

let limitKey = (limit: GatewayLimit) => `${limit.metric}:${limit.interval}`;

// Per-member limits override by metric and interval, closest first; token rules always stack on
// top so a token can't lift its owner's allowance. Shared pools always stack. Enforced per-member
// limits are always counted, and since limits on one counter keep the lowest enforced amount, a
// closer ruleset can only go below them.
export let resolveLimits = (
  chain: ChainEntry[],
  ids: LimitScopeIds
): EffectiveLimitScope[] => {
  let member: { scope: LimitCounterScope; scopeId: string } = ids.consumerScopeId
    ? { scope: 'consumer', scopeId: ids.consumerScopeId }
    : { scope: 'token', scopeId: ids.tokenId };

  let scopes = new Map<string, EffectiveLimitScope>();
  let seen = new Set<string>();

  let add = (scope: LimitCounterScope, scopeId: string, limit: EffectiveLimit) => {
    let key = `${scope}:${scopeId}`;
    if (seen.has(`${key}:${limit.id}`)) return;
    seen.add(`${key}:${limit.id}`);

    let existing = scopes.get(key);
    if (existing) existing.limits.push(limit);
    else scopes.set(key, { scope, scopeId, limits: [limit] });
  };

  let decided = new Set<string>();

  for (let entry of chain) {
    let tagged = entry.limits.map(limit => ({ ...limit, rulesetId: entry.id }));
    let memberLimits = tagged.filter(limit => limit.pool == 'member');
    let sharedLimits = tagged.filter(limit => limit.pool == 'shared');

    if (entry.tier == 'token') {
      for (let limit of tagged) add('token', ids.tokenId, limit);
      continue;
    }

    let keysHere = new Set(memberLimits.map(limitKey));
    for (let limit of memberLimits) {
      let enforced = limit.enforced && canEnforce(entry);
      if (enforced || !decided.has(limitKey(limit))) add(member.scope, member.scopeId, limit);
    }
    for (let key of keysHere) decided.add(key);

    for (let limit of sharedLimits) {
      if (entry.tier == 'global') add('instance', ids.instanceId, limit);
      else if (entry.tier == 'group') {
        for (let assignmentId of entry.groupAssignmentIds) {
          add('assignment', assignmentId, limit);
        }
      } else add(member.scope, member.scopeId, limit);
    }
  }

  return [...scopes.values()];
};

export let resolveEffectiveRules = (
  chain: ChainEntry[],
  ids: LimitScopeIds
): EffectiveRules => {
  let guardrails = resolveGuardrails(chain);

  let responseCache = resolveLocked(chain, entry => entry.config.responseCache);
  let promptCaching = resolveLocked(chain, entry => entry.config.promptCaching);

  let zdr = resolveStrictFlag(
    chain,
    entry => entry.config.data?.zdr,
    value => value.required,
    values => values.some(Boolean)
  );
  let contentLogging = resolveStrictFlag(
    chain,
    entry => entry.config.data?.contentLogging,
    value => value.enabled,
    values => values.every(Boolean)
  );

  let sources: RuleSources = {
    ...guardrails.sources,
    responseCache: responseCache.sources,
    promptCaching: promptCaching.sources,
    'data.zdr': zdr.sources,
    'data.contentLogging': contentLogging.sources
  } satisfies Record<RulesetUnit, RuleSource[]>;

  let rulesets = chain.map(entry => ({
    id: entry.id,
    kind: entry.kind,
    name: entry.name,
    tier: entry.tier,
    revision: entry.revision
  }));

  return {
    key: hash({
      rulesets: chain.map(entry => [entry.id, entry.revision, entry.tier]),
      ids
    }),
    rulesets,
    modelAccess: chain.flatMap(entry =>
      entry.modelAccessPolicy
        ? [
            {
              policyId: entry.modelAccessPolicy.id,
              revision: entry.modelAccessPolicy.revision,
              rulesetId: entry.id,
              tier: entry.tier
            }
          ]
        : []
    ),
    guardrails: guardrails.resolved,
    responseCache: {
      enabled: responseCache.value?.enabled ?? defaultResponseCache.enabled,
      ttlSeconds: responseCache.value?.ttlSeconds ?? defaultResponseCache.ttlSeconds,
      scope: responseCache.value?.scope ?? defaultResponseCache.scope
    },
    promptCaching: {
      mode: promptCaching.value?.mode ?? defaultPromptCaching.mode,
      affinity: promptCaching.value?.affinity ?? defaultPromptCaching.affinity
    },
    data: { zdrRequired: zdr.value, contentLogging: contentLogging.value },
    limits: resolveLimits(chain, ids),
    sources
  };
};
