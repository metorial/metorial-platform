import {
  metorialProviderSlug,
  platformConnectionKey,
  type UsageFilter
} from '@mtsrc/ai-gateway-spec';

let isPlatform = { 'route.connectionOwner': 'platform' };

// Platform routes are one "connection" and one "provider" to tenants, so `metorial` in either list
// matches them instead of an id or slug (the underlying provider is never exposed).
let refOrPlatform = (d: { values: string[]; platformKey: string; field: string }) => {
  let refs = d.values.filter(value => value != d.platformKey);
  let clauses: Record<string, unknown>[] = [];

  if (refs.length) {
    clauses.push({ 'route.connectionOwner': 'customer', [d.field]: { $in: refs } });
  }
  if (refs.length < d.values.length) clauses.push(isPlatform);

  return clauses.length ? { $or: clauses } : { _id: { $in: [] } };
};

// Rule ids are only unique within a virtual model, so rules are addressed as `<virtualModelId>:<ruleId>`.
let ruleMatch = (ruleIds: string[]) => {
  let clauses = ruleIds.map(key => {
    let separator = key.indexOf(':');
    if (separator < 0) return { 'virtualModel.ruleId': key };

    return {
      'virtualModel.id': key.slice(0, separator),
      'virtualModel.ruleId': key.slice(separator + 1)
    };
  });

  return clauses.length ? { $or: clauses } : { _id: { $in: [] } };
};

let guardrailMatch = (guardrail: NonNullable<UsageFilter['guardrail']>) => {
  let match = {
    ...(guardrail.check ? { check: guardrail.check } : {}),
    ...(guardrail.action ? { action: guardrail.action } : {})
  };

  return Object.keys(match).length
    ? { 'guardrails.matches': { $elemMatch: match } }
    : { 'guardrails.matches.0': { $exists: true } };
};

// Always led by `instanceId` and `timing.receivedAt`, so every dashboard query can use one of the
// instance-prefixed log indexes. An empty list matches nothing rather than everything.
export let usageFilterMatch = (d: { instanceId: string; filter: UsageFilter }) => {
  let { filter } = d;
  let and: Record<string, unknown>[] = [];

  let match: Record<string, unknown> = {
    instanceId: d.instanceId,
    'timing.receivedAt': { $gte: filter.from, $lt: filter.to }
  };

  if (filter.tokenIds) match.tokenId = { $in: filter.tokenIds };
  if (filter.consumerRefs) match.consumerRef = { $in: filter.consumerRefs };
  if (filter.modelSlugs) match['model.slug'] = { $in: filter.modelSlugs };
  if (filter.virtualModelIds) match['virtualModel.id'] = { $in: filter.virtualModelIds };
  if (filter.statuses) match.status = { $in: filter.statuses };
  if (filter.sources) match.source = { $in: filter.sources };
  if (filter.connectionOwner) match['route.connectionOwner'] = filter.connectionOwner;

  if (filter.cacheHit !== undefined) {
    match['cache.hit'] = filter.cacheHit ? true : { $ne: true };
  }

  if (filter.ruleIds) and.push(ruleMatch(filter.ruleIds));
  if (filter.providerSlugs) {
    and.push(
      refOrPlatform({
        values: filter.providerSlugs,
        platformKey: metorialProviderSlug,
        field: 'route.providerSlug'
      })
    );
  }
  if (filter.connectionIds) {
    and.push(
      refOrPlatform({
        values: filter.connectionIds,
        platformKey: platformConnectionKey,
        field: 'route.connectionId'
      })
    );
  }
  if (filter.guardrail) and.push(guardrailMatch(filter.guardrail));

  if (and.length == 1) Object.assign(match, and[0]);
  if (and.length > 1) match.$and = and;

  return match;
};
