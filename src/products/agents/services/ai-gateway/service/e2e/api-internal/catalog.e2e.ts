import { eventually } from '@metorial/e2e';
import {
  catalogFingerprint,
  catalogLabs,
  catalogModels,
  catalogProviders
} from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { expectServiceError } from '@metorial/e2e';
import { gateway } from '../support/client';
import { createConnection, createTenant, useCatalog, useTenant } from '../support/fixtures';

describe('ai-gateway catalog api', () => {
  useCatalog();
  let tenant = useTenant({ settings: { metorialModels: { enabled: false } } });

  it('reports the synced catalog', async () => {
    let status = await gateway.catalog.getSyncStatus({});

    expect(status).toMatchObject({
      object: 'ai_gateway#catalog_sync',
      fingerprint: catalogFingerprint,
      lastError: null
    });
    expect(status.counts).toBeTruthy();
    expect(status.lastSyncedAt).toBeTruthy();
  });

  it('keeps the catalog in place when a sync is requested again', async () => {
    let before = await gateway.catalog.getSyncStatus({});

    expect(await gateway.catalog.requestSync({})).toEqual({ requested: true });

    await eventually(async () => {
      let after = await gateway.catalog.getSyncStatus({});
      expect(after.fingerprint).toBe(before.fingerprint);
      expect(new Date(after.lastCheckedAt!).getTime()).toBeGreaterThanOrEqual(
        new Date(before.lastCheckedAt!).getTime()
      );
    });
  });

  it('lists labs and providers', async () => {
    let labs = await gateway.catalog.listLabs({});
    expect(labs.items.map(lab => lab.slug)).toEqual(expect.arrayContaining([...catalogLabs]));

    let providers = await gateway.catalog.listProviders({});
    let anthropic = providers.items.find(provider => provider.slug == 'anthropic');
    expect(anthropic).toMatchObject({ supported: true });
    expect(anthropic!.modelCount).toBeGreaterThan(0);
    expect(anthropic!.features).toContain('zdr');
    expect(providers.items.map(provider => provider.slug)).toEqual(
      expect.arrayContaining([...catalogProviders])
    );
  });

  it('lists and filters models', async () => {
    let all = await gateway.catalog.listModels({ ...tenant.scope });
    expect(all.items.map(model => model.slug)).toEqual(
      expect.arrayContaining(Object.values(catalogModels))
    );

    let anthropic = await gateway.catalog.listModels({
      ...tenant.scope,
      labSlugs: ['anthropic']
    });
    expect(anthropic.items.every(model => model.lab.slug == 'anthropic')).toBe(true);
    expect(anthropic.items.map(model => model.slug)).toEqual(
      expect.arrayContaining([catalogModels.sonnet, catalogModels.haiku])
    );

    let searched = await gateway.catalog.listModels({ ...tenant.scope, search: 'Haiku' });
    expect(searched.items.map(model => model.slug)).toContain(catalogModels.haiku);
    expect(searched.items.map(model => model.slug)).not.toContain(catalogModels.gpt);
  });

  it('paginates models', async () => {
    let first = await gateway.catalog.listModels({ ...tenant.scope, limit: 1 });
    expect(first.items).toHaveLength(1);
    expect(first.pagination.has_more_after).toBe(true);

    let second = await gateway.catalog.listModels({
      ...tenant.scope,
      limit: 1,
      after: first.items[0]!.id
    });
    expect(second.items[0]!.id).not.toBe(first.items[0]!.id);
  });

  it('gets a model with its capabilities', async () => {
    let [listed] = (await gateway.catalog.listModels({ ...tenant.scope, search: 'Sonnet' }))
      .items;

    let model = await gateway.catalog.getModel({ ...tenant.scope, modelId: listed!.id });
    expect(model).toMatchObject({
      object: 'ai_gateway#model',
      slug: catalogModels.sonnet,
      name: 'Claude Sonnet 5',
      lab: { slug: 'anthropic' },
      contextTokens: 200_000,
      outputTokens: 64_000,
      modalities: { input: ['text'], output: ['text'] },
      availability: { via: [], providers: [] }
    });
  });

  it('filters models by capability, input modality and provider', async () => {
    let slugsFor = async (input: Partial<Parameters<typeof gateway.catalog.listModels>[0]>) =>
      (await gateway.catalog.listModels({ ...tenant.scope, ...input })).items.map(
        model => model.slug
      );

    expect(await slugsFor({ capabilities: ['tools', 'structured_output'] })).toEqual(
      expect.arrayContaining(Object.values(catalogModels))
    );
    expect(await slugsFor({ capabilities: ['attachments'] })).not.toContain(
      catalogModels.sonnet
    );
    expect(await slugsFor({ capabilities: ['reasoning'] })).not.toContain(
      catalogModels.sonnet
    );
    expect(await slugsFor({ inputModalities: ['text'] })).toContain(catalogModels.sonnet);
    expect(await slugsFor({ inputModalities: ['text', 'image'] })).not.toContain(
      catalogModels.sonnet
    );

    let openai = await slugsFor({ providerSlugs: ['openai'] });
    expect(openai).toContain(catalogModels.gpt);
    expect(openai).not.toContain(catalogModels.sonnet);
  });

  it('orders models', async () => {
    let names = async (order: 'asc' | 'desc') =>
      (
        await gateway.catalog.listModels({
          ...tenant.scope,
          providerSlugs: [...catalogProviders],
          orderBy: 'name',
          order
        })
      ).items
        .map(model => model.name)
        .filter(name => ['Claude Haiku 5', 'Claude Sonnet 5', 'GPT 6'].includes(name));

    expect(await names('asc')).toEqual(['Claude Haiku 5', 'Claude Sonnet 5', 'GPT 6']);
    expect(await names('desc')).toEqual(['GPT 6', 'Claude Sonnet 5', 'Claude Haiku 5']);

    let first = await gateway.catalog.listModels({
      ...tenant.scope,
      orderBy: 'context',
      order: 'desc',
      limit: 1
    });
    let second = await gateway.catalog.listModels({
      ...tenant.scope,
      orderBy: 'context',
      order: 'desc',
      limit: 1,
      after: first.items[0]!.id
    });
    expect(first.pagination.has_more_after).toBe(true);
    expect(second.items[0]!.id).not.toBe(first.items[0]!.id);
  });

  it('reports which models an instance can use through its connections', async () => {
    let own = await createTenant({ settings: { metorialModels: { enabled: false } } });
    await createConnection(own, { providerSlug: 'anthropic' });

    let available = await gateway.catalog.listModels({ ...own.scope, available: true });
    expect(available.items.map(model => model.slug).sort()).toEqual(
      [catalogModels.haiku, catalogModels.sonnet].sort()
    );
    expect(available.items[0]!.availability).toEqual({
      via: ['connection'],
      providers: ['anthropic']
    });

    let unavailable = await gateway.catalog.listModels({ ...own.scope, available: false });
    expect(unavailable.items.map(model => model.slug)).toContain(catalogModels.gpt);
    expect(unavailable.items.map(model => model.slug)).not.toContain(catalogModels.sonnet);

    let [gpt] = (await gateway.catalog.listModels({ ...own.scope, search: 'GPT 6' })).items;
    expect(gpt!.availability).toEqual({ via: [], providers: [] });
  });

  it('prices models at the cheapest route the instance can use', async () => {
    let own = await createTenant({ settings: { metorialModels: { enabled: false } } });
    let slugsByPrice = async () =>
      (
        await gateway.catalog.listModels({
          ...own.scope,
          providerSlugs: ['anthropic'],
          orderBy: 'input_price',
          order: 'asc'
        })
      ).items.map(model => [model.slug, model.pricing]);

    expect(await slugsByPrice()).toEqual(
      expect.arrayContaining([
        [
          catalogModels.sonnet,
          { input: 3, output: 15, provider: 'anthropic', available: false }
        ]
      ])
    );

    await createConnection(own, {
      providerSlug: 'anthropic',
      pricingOverride: {
        multiplier: 0.5,
        models: {
          [catalogModels.haiku]: {
            currency: 'USD',
            text: { input: 0.25, output: 1, cacheRead: null, cacheWrite: [], reasoning: null },
            image: null,
            audio: null,
            video: null,
            contextTiers: [],
            units: [],
            webSearchPer1k: null
          }
        }
      }
    });

    let priced = await slugsByPrice();
    expect(priced.slice(0, 2)).toEqual([
      [
        catalogModels.haiku,
        { input: 0.25, output: 1, provider: 'anthropic', available: true }
      ],
      [
        catalogModels.sonnet,
        { input: 1.5, output: 7.5, provider: 'anthropic', available: true }
      ]
    ]);

    let [sonnet] = (await gateway.catalog.listModels({ ...own.scope, search: 'Sonnet' }))
      .items;
    let model = await gateway.catalog.getModel({ ...own.scope, modelId: sonnet!.id });
    expect(model.pricing).toEqual({
      input: 1.5,
      output: 7.5,
      provider: 'anthropic',
      available: true
    });
  });

  it('lists model offerings with pricing', async () => {
    let offerings = await gateway.catalog.listOfferings({ providerSlugs: ['anthropic'] });

    let sonnet = offerings.items.find(
      offering => offering.model?.slug == catalogModels.sonnet
    );
    expect(sonnet).toMatchObject({
      name: 'anthropic:claude-sonnet-5',
      vendorModelId: 'claude-sonnet-5',
      provider: { slug: 'anthropic' }
    });
    expect(sonnet!.pricing).toMatchObject({ text: { input: 3, output: 15 } });
    expect(offerings.items.every(offering => offering.provider.slug == 'anthropic')).toBe(
      true
    );
  });

  it('resolves model names through slugs, aliases and provider pins', async () => {
    let bySlug = await gateway.catalog.resolveModel({ model: catalogModels.sonnet });
    expect(bySlug).toMatchObject({ via: 'slug', model: { slug: catalogModels.sonnet } });

    let byAlias = await gateway.catalog.resolveModel({ model: 'claude-sonnet-latest' });
    expect(byAlias).toMatchObject({ via: 'alias', model: { slug: catalogModels.sonnet } });

    let pinned = await gateway.catalog.resolveModel({ model: 'anthropic:claude-haiku-5' });
    expect(pinned).toMatchObject({ via: 'offering', model: { slug: catalogModels.haiku } });
  });

  it('rejects an unknown model name', async () => {
    await expectServiceError(
      gateway.catalog.resolveModel({ model: 'nobody/nothing' }),
      'model_not_found'
    );
  });
});
