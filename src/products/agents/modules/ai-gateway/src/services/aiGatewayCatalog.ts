import { Service } from '@lowerdeck/service';
import { requireAiGateway, type AiGateway, type AiGatewayInput } from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

type ListModelsInput = AiGatewayInput<AiGateway['catalog']['listModels']>;

export type AiGatewayModelListFilter = Pick<
  ListModelsInput,
  | 'ids'
  | 'labSlugs'
  | 'kinds'
  | 'search'
  | 'capabilities'
  | 'inputModalities'
  | 'providerSlugs'
  | 'available'
  | 'orderBy'
>;

class AiGatewayCatalogServiceImpl {
  listLabs(d: { ids?: string[] } = {}) {
    return createGatewayPaginator(page =>
      requireAiGateway().catalog.listLabs({ ...d, ...page })
    );
  }

  listProviders(d: { ids?: string[] } = {}) {
    return createGatewayPaginator(page =>
      requireAiGateway().catalog.listProviders({ ...d, ...page })
    );
  }

  listModels(d: { instance: ScopedInstance } & AiGatewayModelListFilter) {
    let { instance, ...filter } = d;

    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure({ instance });

      return await gateway.catalog.listModels({ ...scope, ...filter, ...page });
    });
  }

  async getModel(d: { instance: ScopedInstance; modelId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.catalog.getModel({ ...scope, modelId: d.modelId });
  }

  listOfferings(d: { modelIds?: string[]; providerSlugs?: string[] }) {
    return createGatewayPaginator(page =>
      requireAiGateway().catalog.listOfferings({ ...d, ...page })
    );
  }

  async resolveModel(d: { model: string }) {
    return await requireAiGateway().catalog.resolveModel({ model: d.model });
  }
}

export let aiGatewayCatalogService = Service.create(
  'aiGatewayCatalogService',
  () => new AiGatewayCatalogServiceImpl()
).build();
