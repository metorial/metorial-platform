import type { InferenceContentDocument, InferenceLogDocument } from '@mtsrc/ai-gateway-store';
import { describe, expect, it } from 'vitest';
import { splitLogCost } from '../src/lib/cost';
import { decodeLogCursor, encodeLogCursor, olderThanCursor } from '../src/lib/cursor';
import { usageFilterMatch } from '../src/lib/filter';
import { toPublicInferenceLog } from '../src/lib/publicShape';

let from = new Date('2026-11-01T00:00:00Z');
let to = new Date('2026-11-02T00:00:00Z');

let billedCost = (totalUsd: number) => ({
  currency: 'USD' as const,
  priced: true,
  totalUsd,
  components: { input: totalUsd, cacheRead: 0, cacheWrite: 0, output: 0, reasoning: 0 },
  pricingSource: 'offering' as const
});

let decision = (costUsd: number, source: 'customer' | 'platform' | null) => ({
  model: 'metorial/router-small',
  source,
  cached: false,
  latencyMs: 20,
  inputTokens: 100,
  costUsd,
  signals: null,
  error: null
});

let virtualModel = (decisionLog: ReturnType<typeof decision> | null) => ({
  id: 'agvm_1',
  slug: 'smart',
  versionId: 'agvv_1',
  versionNumber: 1,
  ruleId: 'hard',
  reason: 'rule' as const,
  trace: [],
  targets: ['openai/gpt-6'],
  skippedTargets: [],
  decision: decisionLog
});

let platformRoute = {
  connectionOwner: 'platform' as const,
  platformConnectionSlug: 'platform_openai',
  providerSlug: 'openai',
  offeringId: 'agof_1',
  vendorModelId: 'gpt-6'
};

let customerRoute = {
  connectionOwner: 'customer' as const,
  connectionId: 'agpc_1',
  providerSlug: 'anthropic',
  offeringId: 'agof_2',
  vendorModelId: 'claude-sonnet-5'
};

let log = (overrides: Partial<InferenceLogDocument> = {}): InferenceLogDocument =>
  ({
    _id: 'aglg_1',
    organizationId: 'agor_1',
    projectId: 'agpr_1',
    instanceId: 'agin_1',
    tokenId: 'agtk_1',
    source: 'api',
    dialect: 'openai_chat',
    operation: 'generate',
    requestedModel: 'smart',
    model: { id: 'agmd_1', slug: 'openai/gpt-6', labSlug: 'openai' },
    route: platformRoute,
    attempts: [
      { ...platformRoute, startedAt: from, durationMs: 100, outcome: 'succeeded' as const }
    ],
    status: 'succeeded',
    cost: { totalUsd: 0.03, customerUsd: 0, metorialUsd: 0.03, decisionUsd: 0 },
    billedCost: billedCost(0.03),
    timing: { receivedAt: from, completedAt: from, totalMs: 120 },
    request: {},
    hasContent: true,
    expiresAt: to,
    ...overrides
  }) as InferenceLogDocument;

describe('usageFilterMatch', () => {
  it('leads with the instance and the time range', () => {
    let match = usageFilterMatch({ instanceId: 'agin_1', filter: { from, to } });

    expect(match).toEqual({
      instanceId: 'agin_1',
      'timing.receivedAt': { $gte: from, $lt: to }
    });
    expect(Object.keys(match).slice(0, 2)).toEqual(['instanceId', 'timing.receivedAt']);
  });

  it('maps list filters to $in', () => {
    let match = usageFilterMatch({
      instanceId: 'agin_1',
      filter: {
        from,
        to,
        tokenIds: ['agtk_1'],
        consumerRefs: ['user_1'],
        modelSlugs: ['openai/gpt-6'],
        virtualModelIds: ['agvm_1'],
        statuses: ['failed'],
        sources: ['playground']
      }
    });

    expect(match).toMatchObject({
      tokenId: { $in: ['agtk_1'] },
      consumerRef: { $in: ['user_1'] },
      'model.slug': { $in: ['openai/gpt-6'] },
      'virtualModel.id': { $in: ['agvm_1'] },
      status: { $in: ['failed'] },
      source: { $in: ['playground'] }
    });
  });

  it('matches metorial as platform routes and never by the underlying provider', () => {
    let match = usageFilterMatch({
      instanceId: 'agin_1',
      filter: { from, to, providerSlugs: ['metorial', 'anthropic'] }
    });

    expect(match.$or).toEqual([
      { 'route.connectionOwner': 'customer', 'route.providerSlug': { $in: ['anthropic'] } },
      { 'route.connectionOwner': 'platform' }
    ]);
  });

  it('matches nothing for an empty list', () => {
    let match = usageFilterMatch({
      instanceId: 'agin_1',
      filter: { from, to, connectionIds: [] }
    });

    expect(match._id).toEqual({ $in: [] });
  });

  it('addresses rules by virtual model and combines several $or clauses', () => {
    let match = usageFilterMatch({
      instanceId: 'agin_1',
      filter: { from, to, ruleIds: ['agvm_1:hard'], connectionIds: ['metorial'] }
    });

    expect(match.$and).toEqual([
      { $or: [{ 'virtualModel.id': 'agvm_1', 'virtualModel.ruleId': 'hard' }] },
      { $or: [{ 'route.connectionOwner': 'platform' }] }
    ]);
  });

  it('filters cache hits and guardrail matches', () => {
    expect(
      usageFilterMatch({ instanceId: 'agin_1', filter: { from, to, cacheHit: false } })[
        'cache.hit'
      ]
    ).toEqual({ $ne: true });

    expect(
      usageFilterMatch({
        instanceId: 'agin_1',
        filter: { from, to, guardrail: { check: 'pii', action: 'redact' } }
      })
    ).toMatchObject({
      'guardrails.matches': { $elemMatch: { check: 'pii', action: 'redact' } }
    });

    expect(
      usageFilterMatch({ instanceId: 'agin_1', filter: { from, to, guardrail: {} } })
    ).toMatchObject({ 'guardrails.matches.0': { $exists: true } });
  });
});

describe('splitLogCost', () => {
  it('attributes platform routes and platform decisions to Metorial', () => {
    expect(
      splitLogCost({
        billedCost: billedCost(0.5),
        route: platformRoute,
        virtualModel: virtualModel(decision(0.25, 'platform'))
      })
    ).toEqual({ totalUsd: 0.75, customerUsd: 0, metorialUsd: 0.75, decisionUsd: 0.25 });
  });

  it('attributes customer connections to the customer', () => {
    expect(
      splitLogCost({
        billedCost: billedCost(0.5),
        route: customerRoute,
        virtualModel: virtualModel(decision(0.25, 'platform'))
      })
    ).toEqual({ totalUsd: 0.75, customerUsd: 0.5, metorialUsd: 0.25, decisionUsd: 0.25 });
  });

  it('is zero for rejected requests', () => {
    expect(splitLogCost({})).toEqual({
      totalUsd: 0,
      customerUsd: 0,
      metorialUsd: 0,
      decisionUsd: 0
    });
  });
});

describe('log cursors', () => {
  it('round-trips the receipt time and id', () => {
    let cursor = encodeLogCursor({ _id: 'aglg_1', timing: { receivedAt: from } as any });

    expect(decodeLogCursor(cursor)).toEqual({ receivedAt: from, id: 'aglg_1' });
    expect(olderThanCursor(decodeLogCursor(cursor)).$or).toHaveLength(2);
  });

  it('rejects malformed cursors', () => {
    expect(() => decodeLogCursor('nope')).toThrow(/cursor/);
    expect(() => decodeLogCursor('abc:aglg_1')).toThrow(/cursor/);
  });
});

describe('toPublicInferenceLog', () => {
  it('hides the provider behind metorial routes', () => {
    let shape = toPublicInferenceLog(log());

    expect(shape.route).toEqual({
      provider: 'metorial',
      connection_owner: 'platform',
      connection_id: null,
      vendor_model_id: null
    });
    expect(shape.attempts[0]).toMatchObject({ provider: 'metorial', connection_id: null });
    expect(JSON.stringify(shape)).not.toContain('platform_openai');
  });

  it('reports the cost split and the billed cost', () => {
    let shape = toPublicInferenceLog(log());

    expect(shape.cost).toEqual({
      total_usd: 0.03,
      customer_usd: 0,
      metorial_usd: 0.03,
      decision_usd: 0
    });
    expect(shape.billed_cost).toMatchObject({ total_usd: 0.03, pricing_source: 'offering' });
  });

  it('carries the source, actor and forced signals', () => {
    let shape = toPublicInferenceLog(
      log({
        source: 'playground',
        actorRef: 'user_1',
        virtualModel: {
          ...virtualModel(decision(0, null)),
          decision: {
            ...decision(0, null),
            forced: ['difficulty']
          }
        }
      })
    );

    expect(shape).toMatchObject({ source: 'playground', actor_id: 'user_1' });
    expect(shape.virtual_model!.decision!.forced).toEqual(['difficulty']);
  });

  it('builds a replay body aimed at the requested model', () => {
    let content = {
      _id: 'aglg_1',
      instanceId: 'agin_1',
      request: { model: 'openai/gpt-6', messages: [{ role: 'user', content: 'Hi' }] },
      response: { id: 'x' },
      expiresAt: to
    } as InferenceContentDocument;

    expect(toPublicInferenceLog(log(), { content }).replay_body).toEqual({
      model: 'smart',
      messages: [{ role: 'user', content: 'Hi' }]
    });
    expect(
      toPublicInferenceLog(log({ operation: 'count_tokens' }), { content }).replay_body
    ).toBeNull();
    expect(toPublicInferenceLog(log()).replay_body).toBeNull();
  });
});
