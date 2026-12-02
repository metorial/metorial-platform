import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { db, type Prisma } from '@mtsrc/ai-gateway-db';
import type { ModelCapabilityFilter, ModelListOrder } from '@mtsrc/ai-gateway-spec';
import { getProviderModelCounts } from '../lib/modelCounts';
import {
  getModelListPrices,
  pageOfIds,
  sortModels,
  type ModelListPrices,
  type ModelListUsage
} from '../lib/modelOrder';
import { routableModelStatuses } from '../lib/status';

export let modelInclude = { lab: true } as const;

export type PriceableModel = { oid: bigint; id: string; slug: string; lab: { slug: string } };

let capabilityEquals = (path: string[], values: boolean[]): Prisma.ModelWhereInput => ({
  OR: values.map(equals => ({ capabilities: { path, equals } }))
});

// `reasoning` and `promptCaching` are objects or null, so they're matched through a boolean field
// that every non-null value has.
let capabilityWhere = (capability: ModelCapabilityFilter): Prisma.ModelWhereInput => {
  if (capability == 'reasoning')
    return capabilityEquals(['reasoning', 'toggle'], [true, false]);
  if (capability == 'prompt_caching')
    return capabilityEquals(['promptCaching', 'implicit'], [true, false]);
  if (capability == 'structured_output') return capabilityEquals(['structuredOutput'], [true]);

  return capabilityEquals([capability], [true]);
};

export let offeringInclude = { provider: true, model: { include: modelInclude } } as const;

class CatalogServiceImpl {
  async listLabs(d: { ids?: string[] } = {}) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.lab.findMany({
            ...opts,
            where: { removedAt: null, id: d.ids?.length ? { in: d.ids } : undefined }
          })
      )
    );
  }

  async getLab(d: { labId: string }) {
    let lab = await db.lab.findFirst({
      where: { OR: [{ id: d.labId }, { slug: d.labId }], removedAt: null }
    });
    if (!lab) throw new ServiceError(notFoundError('lab'));

    return lab;
  }

  async listProviders(d: { ids?: string[] } = {}) {
    return Paginator.create(({ prisma }) =>
      prisma(async opts => {
        let [providers, counts] = await Promise.all([
          db.provider.findMany({
            ...opts,
            where: { removedAt: null, id: d.ids?.length ? { in: d.ids } : undefined }
          }),
          getProviderModelCounts({})
        ]);

        return providers.map(provider => ({
          ...provider,
          modelCount: counts[provider.id] ?? 0
        }));
      })
    );
  }

  async getProvider(d: { providerId: string }) {
    let provider = await db.provider.findFirst({
      where: { OR: [{ id: d.providerId }, { slug: d.providerId }], removedAt: null }
    });
    if (!provider) throw new ServiceError(notFoundError('provider'));

    let counts = await getProviderModelCounts({});

    return { ...provider, modelCount: counts[provider.id] ?? 0 };
  }

  async getProviderModelCounts() {
    return await getProviderModelCounts({});
  }

  async listModels(
    d: {
      ids?: string[];
      labSlugs?: string[];
      kinds?: string[];
      search?: string;
      capabilities?: ModelCapabilityFilter[];
      inputModalities?: string[];
      providerSlugs?: string[];
      restrictTo?: Prisma.ModelWhereInput;
      orderBy?: ModelListOrder;
      pricesFor?: (models: PriceableModel[]) => Promise<ModelListPrices>;
      usageFor?: () => Promise<ModelListUsage>;
    } = {}
  ) {
    let where: Prisma.ModelWhereInput = {
      removedAt: null,
      status: { in: routableModelStatuses },
      id: d.ids?.length ? { in: d.ids } : undefined,
      kind: d.kinds?.length ? { in: d.kinds } : undefined,
      lab: d.labSlugs?.length ? { slug: { in: d.labSlugs } } : undefined,
      inputModalities: d.inputModalities?.length ? { hasEvery: d.inputModalities } : undefined,
      AND: [
        d.search
          ? {
              OR: [
                { slug: { contains: d.search, mode: 'insensitive' } },
                { name: { contains: d.search, mode: 'insensitive' } }
              ]
            }
          : {},
        ...(d.capabilities ?? []).map(capabilityWhere),
        d.providerSlugs?.length
          ? {
              offerings: {
                some: {
                  removedAt: null,
                  status: { in: routableModelStatuses },
                  provider: { slug: { in: d.providerSlugs } }
                }
              }
            }
          : {},
        d.restrictTo ?? {}
      ]
    };

    let orderBy = d.orderBy;
    if (!orderBy) {
      return Paginator.create(({ prisma }) =>
        prisma(
          async opts => await db.model.findMany({ ...opts, where, include: modelInclude })
        )
      );
    }

    return Paginator.create(({ externalCursor }) =>
      externalCursor(async page => {
        let candidates = await db.model.findMany({
          where,
          select: {
            oid: true,
            id: true,
            slug: true,
            name: true,
            contextTokens: true,
            releaseDate: true,
            kind: true,
            defaultRank: true,
            lab: { select: { slug: true } }
          }
        });

        let prices: ModelListPrices = {};
        if (orderBy.endsWith('_price')) {
          prices = d.pricesFor ? await d.pricesFor(candidates) : await getModelListPrices({});
        }

        let usage = orderBy == 'recommended' ? await d.usageFor?.() : undefined;

        let sorted = sortModels(candidates, { orderBy, order: page.order, prices, usage });
        let { ids, nextCursor, prevCursor } = pageOfIds(
          sorted.map(model => model.id),
          page
        );

        let models = await db.model.findMany({
          where: { id: { in: ids } },
          include: modelInclude
        });
        let byId = new Map(models.map(model => [model.id, model]));

        return {
          items: ids.map(id => byId.get(id)).filter(model => model !== undefined),
          nextCursor,
          prevCursor
        };
      })
    );
  }

  async getModel(d: { modelId: string }) {
    let model = await db.model.findFirst({
      where: { OR: [{ id: d.modelId }, { slug: d.modelId }], removedAt: null },
      include: modelInclude
    });
    if (!model) throw new ServiceError(notFoundError('model'));

    return model;
  }

  async listOfferings(d: { modelIds?: string[]; providerSlugs?: string[] }) {
    let where: Prisma.ModelOfferingWhereInput = {
      removedAt: null,
      status: { in: routableModelStatuses },
      model: d.modelIds?.length
        ? { OR: [{ id: { in: d.modelIds } }, { slug: { in: d.modelIds } }] }
        : undefined,
      provider: d.providerSlugs?.length ? { slug: { in: d.providerSlugs } } : undefined
    };

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.modelOffering.findMany({ ...opts, where, include: offeringInclude })
      )
    );
  }
}

export let catalogService = Service.create(
  'catalogService',
  () => new CatalogServiceImpl()
).build();
