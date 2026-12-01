import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { applyConnectionPricing } from '@mtsrc/ai-gateway-cost';
import { db, type Instance, type Prisma } from '@mtsrc/ai-gateway-db';
import {
  cheapestPrice,
  getModelListPrices,
  modelInclude,
  routableModelStatuses,
  textPriceSummary,
  type ModelListPrices,
  type ModelPriceSummary,
  type PriceableModel
} from '@mtsrc/ai-gateway-module-catalog';
import { platformConnectionRegistry } from '@mtsrc/ai-gateway-module-credentials';
import { supportedProviderSlugs } from '@mtsrc/ai-gateway-providers';
import {
  hasFeatures,
  metorialProviderSlug,
  providerFeatures,
  resolveInstanceSettings,
  type ConnectionPricingOverride,
  type GatewayPrincipal,
  type Pricing,
  type ProviderFeature,
  type ResolvedInstanceSettings
} from '@mtsrc/ai-gateway-spec';
import { isModelAllowed } from '../lib/allowedModels';
import {
  selectCandidates,
  type ConnectionStatus,
  type RouteDraw,
  type RouteTarget,
  type RoutingRuleOption
} from '../lib/candidates';
import {
  modelNotAllowedError,
  modelNotFoundError,
  modelUnavailableError
} from '../lib/errors';
import { parseModelName, resolveModelName } from '../lib/modelName';
import { allRoutingRules } from '../definitions/routingRules';
import { databaseModelNameSource } from '../lib/source';

let providerSlugs = new Set(supportedProviderSlugs);

let usableConnectionStatuses: ConnectionStatus[] = ['valid', 'pending'];

let platformRules = (): RoutingRuleOption[] =>
  allRoutingRules.flatMap(rule => {
    let status = platformConnectionRegistry.status(rule.connection.slug);
    if (!status) return [];

    return [
      {
        slug: rule.slug,
        priority: rule.priority,
        weight: rule.weight,
        labSlug: rule.labSlug,
        modelSlug: rule.modelSlug,
        pricingOverride: rule.pricingOverride,
        connection: {
          slug: rule.connection.slug,
          providerSlug: rule.connection.providerSlug,
          status,
          features: rule.connection.features
        }
      }
    ];
  });

let routableOfferingWhere = (providerSlugs: string[]): Prisma.ModelOfferingWhereInput => ({
  removedAt: null,
  status: { in: routableModelStatuses },
  provider: { slug: { in: providerSlugs }, removedAt: null }
});

let requiredFeaturesFor = (d: {
  settings: ResolvedInstanceSettings;
  requiredFeatures?: ProviderFeature[];
}) => {
  let required = new Set(d.requiredFeatures ?? []);
  if (d.settings.zdrRequired) required.add('zdr');

  return [...required];
};

type Reachability = {
  customerConnections: {
    providerSlug: string;
    pricingOverride: ConnectionPricingOverride | null;
  }[];
  customerProviders: string[];
  rules: RoutingRuleOption[];
};

export type ModelPrice = ModelPriceSummary & { available: boolean };

export type ModelAccess = { availability: ModelAvailability; pricing: ModelPrice | null };

export type ModelAvailability = {
  via: ('connection' | 'metorial')[];
  providers: string[];
};

let ruleMatchesModel = (rule: RoutingRuleOption, model: { slug: string; labSlug: string }) =>
  rule.modelSlug ? rule.modelSlug == model.slug : rule.labSlug == model.labSlug;

let noFeatureMatchError = (requiredFeatures: ProviderFeature[]) =>
  modelUnavailableError({
    message: `No provider connection with ${requiredFeatures
      .map(feature => providerFeatures[feature].name.toLowerCase())
      .join(' and ')} enabled offers the requested model.`
  });

class RouteServiceImpl {
  async resolveModel(d: { model: string }) {
    let request = parseModelName(d.model, providerSlugs);
    let resolved = await resolveModelName(request, databaseModelNameSource);
    if (!resolved) throw new ServiceError(modelNotFoundError());

    return { request, ...resolved };
  }

  async route(d: {
    principal: GatewayPrincipal;
    model: string;
    requiredFeatures?: ProviderFeature[];
    draw?: RouteDraw;
    allowedModelsChecked?: boolean;
  }) {
    let { request, model, via } = await this.resolveModel({ model: d.model });
    let requiredFeatures = requiredFeaturesFor({
      settings: d.principal.instance.settings,
      requiredFeatures: d.requiredFeatures
    });

    if (
      !d.allowedModelsChecked &&
      !isModelAllowed({
        allowedModels: d.principal.token.allowedModels,
        requested: d.model,
        modelSlug: model.slug
      })
    ) {
      throw new ServiceError(modelNotAllowedError());
    }

    let instance = await this.getInstance(d.principal.instance.id);

    let target: RouteTarget =
      request.kind == 'pinned'
        ? {
            kind: 'provider',
            providerSlug: request.providerSlug,
            vendorModelId: via == 'offering' ? request.vendorModelId : undefined
          }
        : request.kind == 'metorial'
          ? { kind: 'metorial' }
          : { kind: 'any' };

    let rules =
      d.principal.instance.settings.metorialModelsEnabled && target.kind != 'provider'
        ? platformRules()
        : [];

    let [offerings, connections] = await Promise.all([
      db.modelOffering.findMany({
        where: {
          ...routableOfferingWhere(supportedProviderSlugs),
          model: { slug: model.slug }
        },
        select: {
          id: true,
          vendorModelId: true,
          pricing: true,
          provider: { select: { slug: true } }
        }
      }),
      db.providerConnection.findMany({
        where: {
          instanceOid: instance.oid,
          archivedAt: null,
          status: { in: usableConnectionStatuses }
        },
        select: {
          id: true,
          priority: true,
          status: true,
          features: true,
          pricingOverride: true,
          createdAt: true,
          provider: { select: { slug: true } }
        }
      })
    ]);

    let candidates = selectCandidates({
      model,
      target,
      metorialEnabled: d.principal.instance.settings.metorialModelsEnabled,
      requiredFeatures,
      draw: d.draw,

      offerings: offerings.map(offering => ({
        id: offering.id,
        providerSlug: offering.provider.slug,
        vendorModelId: offering.vendorModelId,
        pricing: offering.pricing
      })),

      connections: connections.map(connection => ({
        id: connection.id,
        providerSlug: connection.provider.slug,
        priority: connection.priority,
        status: connection.status,
        features: connection.features,
        pricingOverride: connection.pricingOverride,
        createdAt: connection.createdAt
      })),

      rules
    });

    if (!candidates.length) {
      throw new ServiceError(
        requiredFeatures.length
          ? noFeatureMatchError(requiredFeatures)
          : modelUnavailableError()
      );
    }

    return { request, model, via, candidates };
  }

  async listAvailableModels(d: {
    principal: GatewayPrincipal;
    requiredFeatures?: ProviderFeature[];
  }) {
    let instance = await this.getInstance(d.principal.instance.id);
    let reachable = this.reachableModelWhere(
      await this.reachability({
        instanceOid: instance.oid,
        settings: d.principal.instance.settings,
        requiredFeatures: d.requiredFeatures
      })
    );
    if (!reachable.length) return [];

    let models = await db.model.findMany({
      where: { removedAt: null, status: { in: routableModelStatuses }, OR: reachable },
      include: modelInclude,
      orderBy: { slug: 'asc' }
    });

    return models.filter(model =>
      isModelAllowed({
        allowedModels: d.principal.token.allowedModels,
        requested: model.slug,
        modelSlug: model.slug
      })
    );
  }

  // Narrows a catalog query to the models the instance can route to right now, without token
  // restrictions.
  async availableModelFilter(d: {
    instance: Pick<Instance, 'oid' | 'settings'>;
  }): Promise<Prisma.ModelWhereInput> {
    let reachable = this.reachableModelWhere(
      await this.reachability({
        instanceOid: d.instance.oid,
        settings: resolveInstanceSettings(d.instance.settings)
      })
    );

    return reachable.length ? { OR: reachable } : { oid: { in: [] } };
  }

  // Which routes can serve each model for the instance, the same way `route` picks candidates.
  // Metorial routes are reported as the `metorial` provider, never as the provider behind them.
  // The price is the cheapest of those routes as billed, so connection and routing rule price
  // overrides apply; models without a route fall back to the cheapest catalog offering.
  async getModelAccess(d: {
    instance: Pick<Instance, 'oid' | 'settings'>;
    models: PriceableModel[];
  }): Promise<Map<bigint, ModelAccess>> {
    let { customerConnections, rules } = await this.reachability({
      instanceOid: d.instance.oid,
      settings: resolveInstanceSettings(d.instance.settings)
    });
    let candidateProviders = [
      ...new Set([
        ...customerConnections.map(connection => connection.providerSlug),
        ...rules.map(rule => rule.connection.providerSlug)
      ])
    ];

    let [offerings, catalogPrices] = await Promise.all([
      candidateProviders.length && d.models.length
        ? db.modelOffering.findMany({
            where: {
              ...routableOfferingWhere(candidateProviders),
              modelOid: { in: d.models.map(model => model.oid) }
            },
            select: { modelOid: true, pricing: true, provider: { select: { slug: true } } }
          })
        : [],
      d.models.length ? getModelListPrices({}) : ({} as ModelListPrices)
    ]);

    let offeringsOf = new Map<bigint, Map<string, (Pricing | null)[]>>();
    for (let offering of offerings) {
      if (offering.modelOid === null) continue;
      let byProvider = offeringsOf.get(offering.modelOid) ?? new Map();
      byProvider.set(offering.provider.slug, [
        ...(byProvider.get(offering.provider.slug) ?? []),
        offering.pricing
      ]);
      offeringsOf.set(offering.modelOid, byProvider);
    }

    return new Map(
      d.models.map(model => {
        let offered = offeringsOf.get(model.oid) ?? new Map<string, (Pricing | null)[]>();
        let connections = customerConnections.filter(connection =>
          offered.has(connection.providerSlug)
        );
        let matchingRules = rules.filter(
          rule =>
            ruleMatchesModel(rule, { slug: model.slug, labSlug: model.lab.slug }) &&
            offered.has(rule.connection.providerSlug)
        );
        let connectionProviders = [
          ...new Set(connections.map(connection => connection.providerSlug))
        ].sort();

        let availability: ModelAvailability = {
          via: [
            ...(connectionProviders.length ? ['connection' as const] : []),
            ...(matchingRules.length ? ['metorial' as const] : [])
          ],
          providers: [
            ...connectionProviders,
            ...(matchingRules.length ? [metorialProviderSlug] : [])
          ]
        };

        let routePrices = [
          ...connections.flatMap(connection =>
            offered.get(connection.providerSlug)!.map(pricing =>
              textPriceSummary(
                applyConnectionPricing({
                  override: connection.pricingOverride,
                  modelSlug: model.slug,
                  pricing
                }).pricing,
                connection.providerSlug
              )
            )
          ),
          ...matchingRules.flatMap(rule =>
            offered
              .get(rule.connection.providerSlug)!
              .map(pricing =>
                textPriceSummary(rule.pricingOverride ?? pricing, metorialProviderSlug)
              )
          )
        ];

        let available = cheapestPrice(routePrices);
        let catalog = catalogPrices[model.id];
        let pricing: ModelPrice | null = available
          ? { ...available, available: true }
          : catalog
            ? { ...catalog, available: false }
            : null;

        return [model.oid, { availability, pricing }] as const;
      })
    );
  }

  async getModelPrices(d: {
    instance: Pick<Instance, 'oid' | 'settings'>;
    models: PriceableModel[];
  }): Promise<ModelListPrices> {
    let access = await this.getModelAccess(d);

    return Object.fromEntries(
      d.models.flatMap(model => {
        let pricing = access.get(model.oid)?.pricing;
        return pricing ? [[model.id, pricing]] : [];
      })
    );
  }

  private async reachability(d: {
    instanceOid: bigint;
    settings: ResolvedInstanceSettings;
    requiredFeatures?: ProviderFeature[];
  }): Promise<Reachability> {
    let requiredFeatures = requiredFeaturesFor(d);

    let connections = await db.providerConnection.findMany({
      where: {
        instanceOid: d.instanceOid,
        archivedAt: null,
        status: { in: usableConnectionStatuses }
      },
      select: { features: true, pricingOverride: true, provider: { select: { slug: true } } }
    });

    let rules = d.settings.metorialModelsEnabled
      ? platformRules().filter(
          rule =>
            usableConnectionStatuses.includes(rule.connection.status) &&
            hasFeatures(rule.connection.features, requiredFeatures)
        )
      : [];

    let customerConnections = connections
      .filter(connection => hasFeatures(connection.features, requiredFeatures))
      .map(connection => ({
        providerSlug: connection.provider.slug,
        pricingOverride: connection.pricingOverride
      }));
    let customerProviders = [
      ...new Set(customerConnections.map(connection => connection.providerSlug))
    ];

    return { customerConnections, customerProviders, rules };
  }

  private reachableModelWhere(reach: Reachability): Prisma.ModelWhereInput[] {
    return [
      ...(reach.customerProviders.length
        ? [{ offerings: { some: routableOfferingWhere(reach.customerProviders) } }]
        : []),
      ...reach.rules.map(rule => ({
        ...(rule.modelSlug ? { slug: rule.modelSlug } : { lab: { slug: rule.labSlug! } }),
        offerings: { some: routableOfferingWhere([rule.connection.providerSlug]) }
      }))
    ];
  }

  private async getInstance(instanceId: string) {
    let instance = await db.instance.findUnique({
      where: { id: instanceId },
      select: { oid: true }
    });
    if (!instance) throw new ServiceError(notFoundError('instance'));

    return instance;
  }
}

export let routeService = Service.create('routeService', () => new RouteServiceImpl()).build();
