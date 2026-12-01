import { summarizeRequest } from '@mtsrc/ai-gateway-request-features';
import type { GatewayPrincipal, VirtualModelDefinition } from '@mtsrc/ai-gateway-spec';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActiveVirtualModel } from '../src/lib/lookup';

let mocks = vi.hoisted(() => ({
  route: vi.fn(),
  runDecision: vi.fn(),
  charge: vi.fn(),
  resolveDecisionBackend: vi.fn(),
  memoStore: new Map<string, unknown>()
}));

vi.mock('@mtsrc/ai-gateway-module-billing', () => ({
  billingService: { charge: mocks.charge }
}));

vi.mock('@mtsrc/ai-gateway-module-routing', async importOriginal => ({
  ...(await importOriginal<typeof import('@mtsrc/ai-gateway-module-routing')>()),
  routeService: { route: mocks.route, resolveModel: vi.fn() }
}));

vi.mock('@mtsrc/ai-gateway-decisions', async importOriginal => ({
  ...(await importOriginal<typeof import('@mtsrc/ai-gateway-decisions')>()),
  runDecision: mocks.runDecision
}));

vi.mock('../src/lib/decisionBackend', () => ({
  resolveDecisionBackend: mocks.resolveDecisionBackend
}));

let platformBackend = {
  source: 'platform',
  platformConnectionSlug: 'cloudflare-decisions',
  credentials: { apiToken: 't' },
  config: { accountId: 'a' }
};

vi.mock('../src/lib/lookup', () => ({
  findActiveVirtualModel: vi.fn(),
  findVirtualModelVersion: vi.fn(),
  getTargetProfiles: async (d: { targets: string[] }) =>
    Object.fromEntries(
      d.targets.map(target => [
        target,
        {
          modelSlug: target,
          contextTokens: 100_000,
          inputModalities: target == 'lab/text-only' ? ['text'] : ['text', 'image'],
          supportsTools: true
        }
      ])
    ),
  loadTargetProfiles: vi.fn()
}));

vi.mock('../src/lib/memo', () => ({
  createMemo:
    () =>
    async (key: string, compute: (setTTL: (seconds: number) => void) => Promise<unknown>) => {
      if (mocks.memoStore.has(key)) return { value: mocks.memoStore.get(key), cached: true };

      let ttl = Infinity;
      let value = await compute(seconds => (ttl = seconds));
      if (ttl > 1) mocks.memoStore.set(key, value);

      return { value, cached: false };
    }
}));

let { virtualModelRoutingService } = await import('../src/services/virtualModelRouting');
let lookup = await import('../src/lib/lookup');

let principal = (allowedModels: string[] = []): GatewayPrincipal => ({
  token: {
    id: 'agtk_1',
    kind: 'standard',
    consumerRef: null,
    allowedModels,
    limits: [],
    metadata: {},
    playground: null
  },
  consumer: null,
  organization: { id: 'org', ref: 'org' },
  project: {
    id: 'prj',
    ref: 'prj',
    platformLimits: [],
    disabled: null,
    billingRestriction: null
  },
  instance: {
    id: 'ins',
    ref: 'ins',
    logRetentionDays: 30,
    limits: [],
    settings: {
      contentLogging: { enabled: false, retentionDays: 30 },
      metorialModelsEnabled: true,
      fallbacksEnabled: true,
      zdrRequired: false,
      caching: { enabled: false, ttlSeconds: 3600, scope: 'token' },
      promptCaching: { mode: 'off', affinity: 'instance' },
      guardrails: null
    }
  }
});

let definition: VirtualModelDefinition = {
  decision: { model: 'clef-flash' },
  signals: {
    complexity: {
      type: 'score',
      instructions: 'How hard?',
      levels: ['Easy', 'Medium', 'Hard']
    }
  },
  rules: [
    { id: 'vision', when: 'request.has_images', models: [{ model: 'lab/vision' }] },
    {
      id: 'hard',
      when: 'signals.complexity.level == 2',
      models: [{ model: 'lab/premium' }, { model: 'lab/standard' }],
      overrides: { reasoningEffort: 'high' }
    }
  ],
  default: { models: [{ model: 'lab/standard' }] },
  stickiness: { metadataKey: 'session' }
};

let virtualModel = (overrides: Partial<VirtualModelDefinition> = {}): ActiveVirtualModel => ({
  id: 'agvm_1',
  slug: 'smart',
  name: 'Smart',
  description: null,
  versionId: `agvv_${JSON.stringify(overrides).length}_${Math.random()}`,
  versionNumber: 1,
  definition: { ...definition, ...overrides },
  createdAt: new Date()
});

let decisionResult = (level: number) => ({
  signals: {
    complexity: {
      type: 'score',
      score: level,
      level,
      probability: 0.9,
      confidence: 0.9,
      probabilities: [0.05, 0.05, 0.9]
    }
  },
  model: 'clef-flash',
  inputTokens: 200,
  costUsd: 0.000018,
  latencyMs: 40
});

let candidateFor = (model: string) => ({
  billedProviderSlug: 'metorial',
  providerSlug: model.split('/')[1],
  connectionOwner: 'platform',
  platformConnectionSlug: model,
  routingRuleSlug: 'r',
  offeringId: `off_${model}`,
  vendorModelId: model,
  billedPricing: null,
  billedPricingSource: 'offering',
  providerPricing: null
});

let textRequest = summarizeRequest('openai_chat', {
  messages: [{ role: 'user', content: 'Prove the theorem' }]
});

let imageRequest = summarizeRequest('openai_chat', {
  messages: [
    {
      role: 'user',
      content: [{ type: 'image_url', image_url: { url: 'https://x/y.png' } }]
    }
  ]
});

beforeEach(() => {
  mocks.memoStore.clear();
  mocks.charge.mockReset();
  mocks.resolveDecisionBackend.mockReset();
  mocks.resolveDecisionBackend.mockResolvedValue(platformBackend);
  mocks.runDecision.mockReset();
  mocks.route.mockReset();
  mocks.route.mockImplementation(async (d: { model: string }) => ({
    model: { slug: d.model, labSlug: 'lab' },
    candidates: [candidateFor(d.model)]
  }));
});

describe('routeVirtual', () => {
  it('skips the decision model when a deterministic rule matches', async () => {
    let route = await virtualModelRoutingService.routeVirtual({
      principal: principal(),
      virtualModel: virtualModel(),
      summary: imageRequest,
      metadata: {},
      useCaches: true
    });

    expect(mocks.runDecision).not.toHaveBeenCalled();
    expect(route.virtualModel).toMatchObject({
      ruleId: 'vision',
      reason: 'rule',
      decision: null
    });
    expect(route.candidates.map(candidate => candidate.model.slug)).toEqual(['lab/vision']);
  });

  it('routes on the decision and chains every target as fallbacks', async () => {
    mocks.runDecision.mockResolvedValue(decisionResult(2));

    let route = await virtualModelRoutingService.routeVirtual({
      principal: principal(),
      virtualModel: virtualModel(),
      summary: textRequest,
      metadata: {},
      useCaches: true,
      draw: () => 0.5
    });

    expect(route.virtualModel).toMatchObject({
      ruleId: 'hard',
      decision: { cached: false, source: 'platform', inputTokens: 200 }
    });
    expect(route.overrides).toEqual({ reasoningEffort: 'high' });
    expect(route.candidates.map(candidate => candidate.requestedModel)).toEqual([
      'lab/premium',
      'lab/standard'
    ]);
    expect(mocks.route).toHaveBeenCalledWith(
      expect.objectContaining({ allowedModelsChecked: true })
    );
  });

  it('serves repeated requests from the decision cache', async () => {
    mocks.runDecision.mockResolvedValue(decisionResult(2));
    let model = virtualModel({ stickiness: undefined });

    let run = () =>
      virtualModelRoutingService.routeVirtual({
        principal: principal(),
        virtualModel: model,
        summary: textRequest,
        metadata: {},
        useCaches: true
      });

    await run();
    let second = await run();

    expect(mocks.runDecision).toHaveBeenCalledTimes(1);
    expect(second.virtualModel!.decision).toMatchObject({ cached: true, costUsd: 0 });
  });

  it('falls back to the default when the decision model fails', async () => {
    mocks.runDecision.mockRejectedValue(new Error('boom'));

    let route = await virtualModelRoutingService.routeVirtual({
      principal: principal(),
      virtualModel: virtualModel(),
      summary: textRequest,
      metadata: {},
      useCaches: true
    });

    expect(route.virtualModel).toMatchObject({
      ruleId: null,
      reason: 'default',
      decision: { error: { code: 'unavailable', message: 'boom' } }
    });
  });

  it('fails the request when onError is fail', async () => {
    mocks.runDecision.mockRejectedValue(new Error('boom'));

    await expect(
      virtualModelRoutingService.routeVirtual({
        principal: principal(),
        virtualModel: virtualModel({ decision: { model: 'clef-flash', onError: 'fail' } }),
        summary: textRequest,
        metadata: {},
        useCaches: true
      })
    ).rejects.toThrow(/decision model could not classify/);
  });

  it('pins a conversation to its first route', async () => {
    mocks.runDecision
      .mockResolvedValueOnce(decisionResult(2))
      .mockResolvedValue(decisionResult(0));
    let model = virtualModel();

    let run = (summary = textRequest) =>
      virtualModelRoutingService.routeVirtual({
        principal: principal(),
        virtualModel: model,
        summary,
        metadata: { session: 's1' },
        useCaches: true
      });

    let first = await run();
    let second = await run(
      summarizeRequest('openai_chat', { messages: [{ role: 'user', content: 'thanks!' }] })
    );

    expect(first.virtualModel).toMatchObject({ ruleId: 'hard', reason: 'rule' });
    expect(second.virtualModel).toMatchObject({ ruleId: 'hard', reason: 'sticky' });
    expect(second.candidates[0]!.requestedModel).toBe(first.candidates[0]!.requestedModel);
    expect(mocks.runDecision).toHaveBeenCalledTimes(1);
  });

  it('drops models that cannot handle the request and reports unavailable ones', async () => {
    mocks.route.mockImplementation(async (d: { model: string }) => {
      if (d.model == 'lab/gone') {
        let { ServiceError } = await import('@lowerdeck/error');
        let { modelUnavailableError } = await import('@mtsrc/ai-gateway-module-routing');
        throw new ServiceError(modelUnavailableError());
      }

      return { model: { slug: d.model, labSlug: 'lab' }, candidates: [candidateFor(d.model)] };
    });

    let route = await virtualModelRoutingService.routeVirtual({
      principal: principal(),
      virtualModel: virtualModel({
        rules: [],
        default: {
          models: [{ model: 'lab/text-only' }, { model: 'lab/gone' }, { model: 'lab/vision' }]
        }
      }),
      summary: imageRequest,
      metadata: {},
      useCaches: true,
      draw: () => 0.5
    });

    expect(route.candidates.map(candidate => candidate.model.slug)).toEqual(['lab/vision']);
    expect(route.virtualModel!.skippedTargets).toEqual([
      { model: 'lab/text-only', reason: 'image_input' },
      { model: 'lab/gone', reason: 'unavailable' }
    ]);
  });

  it('checks the token against the virtual model name', async () => {
    await expect(
      virtualModelRoutingService.routeVirtual({
        principal: principal(['anthropic/*']),
        virtualModel: virtualModel(),
        summary: imageRequest,
        metadata: {},
        useCaches: true
      })
    ).rejects.toThrow(/not allowed/);

    await expect(
      virtualModelRoutingService.routeVirtual({
        principal: principal(['smart']),
        virtualModel: virtualModel(),
        summary: imageRequest,
        metadata: {},
        useCaches: true
      })
    ).resolves.toBeTruthy();
  });
});

describe('forced signals', () => {
  it('skips the decision model when every signal is forced', async () => {
    let route = await virtualModelRoutingService.routeVirtual({
      principal: principal(),
      virtualModel: virtualModel(),
      summary: textRequest,
      metadata: {},
      useCaches: true,
      draw: () => 0.5,
      forcedSignals: { complexity: { type: 'score', level: 'Hard' } }
    });

    expect(mocks.runDecision).not.toHaveBeenCalled();
    expect(route.virtualModel).toMatchObject({
      ruleId: 'hard',
      decision: { source: null, cached: false, costUsd: 0, forced: ['complexity'] }
    });
  });

  it('rejects a forced value the definition does not have', async () => {
    await expect(
      virtualModelRoutingService.routeVirtual({
        principal: principal(),
        virtualModel: virtualModel(),
        summary: textRequest,
        metadata: {},
        useCaches: true,
        forcedSignals: { complexity: { type: 'score', level: 9 } }
      })
    ).rejects.toThrow(/no level/);
  });
});

describe('playground sessions', () => {
  let playgroundPrincipal = (): GatewayPrincipal => {
    let base = principal();
    return {
      ...base,
      token: {
        ...base.token,
        id: 'agtk_play',
        kind: 'playground',
        playground: {
          actorRef: 'usr_1',
          metadata: { session: 'from-playground' },
          virtualModel: {
            id: 'agvm_1',
            draftDefinition: { rules: [], default: { models: [{ model: 'lab/draft' }] } },
            forcedSignals: undefined
          }
        }
      }
    };
  };

  it('routes the pinned slug through the draft definition', async () => {
    vi.mocked(lookup.findVirtualModelVersion).mockResolvedValue(virtualModel());

    let route = await virtualModelRoutingService.route({
      principal: playgroundPrincipal(),
      model: 'smart',
      dialect: 'openai_chat',
      body: { messages: [{ role: 'user', content: 'hi' }] },
      metadata: {},
      draw: () => 0.5
    });

    expect(lookup.findActiveVirtualModel).not.toHaveBeenCalled();
    expect(route.virtualModel).toMatchObject({ versionNumber: 0 });
    expect(route.virtualModel!.versionId).toMatch(/^draft_/);
    expect(route.candidates.map(candidate => candidate.requestedModel)).toEqual(['lab/draft']);
  });

  it('leaves other models alone', async () => {
    vi.mocked(lookup.findVirtualModelVersion).mockResolvedValue(virtualModel());
    vi.mocked(lookup.findActiveVirtualModel).mockResolvedValue(null);

    let route = await virtualModelRoutingService.route({
      principal: playgroundPrincipal(),
      model: 'lab/standard',
      dialect: 'openai_chat',
      body: { messages: [{ role: 'user', content: 'hi' }] },
      metadata: {},
      draw: () => 0.5
    });

    expect(route.virtualModel).toBeNull();
    expect(route.candidates.map(candidate => candidate.model.slug)).toEqual(['lab/standard']);
  });
});

describe('decision billing', () => {
  let route = (d: { model?: ActiveVirtualModel; restricted?: boolean } = {}) =>
    virtualModelRoutingService.routeVirtual({
      principal: {
        ...principal(),
        project: {
          ...principal().project,
          billingRestriction: d.restricted ? { reason: 'Out of credits.' } : null
        }
      },
      virtualModel: d.model ?? virtualModel({ stickiness: undefined }),
      summary: textRequest,
      metadata: {},
      useCaches: true
    });

  it('charges a decision that ran on Metorial keys to the project', async () => {
    mocks.runDecision.mockResolvedValue(decisionResult(2));

    await route();

    expect(mocks.charge).toHaveBeenCalledExactlyOnceWith({
      projectId: 'prj',
      costUsd: 0.000018
    });
  });

  it('does not charge a cached decision again', async () => {
    mocks.runDecision.mockResolvedValue(decisionResult(2));
    let model = virtualModel({ stickiness: undefined });

    await route({ model });
    await route({ model });

    expect(mocks.runDecision).toHaveBeenCalledTimes(1);
    expect(mocks.charge).toHaveBeenCalledTimes(1);
  });

  it('never charges decisions on the customer’s own connection', async () => {
    mocks.resolveDecisionBackend.mockResolvedValue({
      ...platformBackend,
      source: 'customer',
      connectionId: 'agpc_1'
    });
    mocks.runDecision.mockResolvedValue(decisionResult(2));

    let result = await route();

    expect(result.virtualModel!.decision).toMatchObject({ source: 'customer' });
    expect(mocks.charge).not.toHaveBeenCalled();
  });

  it('does not charge a decision that failed', async () => {
    mocks.runDecision.mockRejectedValue(new Error('boom'));

    await route();

    expect(mocks.charge).not.toHaveBeenCalled();
  });

  it('hands the billing restriction to backend resolution', async () => {
    mocks.runDecision.mockResolvedValue(decisionResult(2));

    await route({ restricted: true });

    expect(mocks.resolveDecisionBackend).toHaveBeenCalledWith(
      expect.objectContaining({ billingRestriction: { reason: 'Out of credits.' } })
    );
  });
});
