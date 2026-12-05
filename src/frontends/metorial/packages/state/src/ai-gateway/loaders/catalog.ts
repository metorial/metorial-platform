import {
  DashboardInstanceAiGatewayLabsListQuery,
  DashboardInstanceAiGatewayModelOfferingsListQuery,
  DashboardInstanceAiGatewayModelsListQuery,
  DashboardInstanceAiGatewayProvidersListQuery,
  DashboardInstanceAiGatewayRoutingPreviewBody
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';

let maxCatalogPages = 20;

let listAllPages = async <
  T extends { items: unknown[]; pagination: { hasMoreAfter: boolean; after?: string } }
>(
  fetchPage: (after: string | undefined) => Promise<T>
) => {
  let first = await fetchPage(undefined);
  let items = [...first.items];
  let page = first;

  for (
    let i = 1;
    i < maxCatalogPages && page.pagination.hasMoreAfter && page.pagination.after;
    i++
  ) {
    page = await fetchPage(page.pagination.after);
    items.push(...page.items);
  }

  return { ...first, items: items as T['items'], pagination: page.pagination };
};

export let aiGatewayLabsLoader = createLoader({
  name: 'aiGatewayLabs',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayLabsListQuery) =>
    withAuth(sdk => sdk.aiGateway.labs.list(i.instanceId, i)),
  mutators: {}
});

export let aiGatewayAllLabsLoader = createLoader({
  name: 'aiGatewayAllLabs',
  parents: [],
  fetch: (i: { instanceId: string }) =>
    withAuth(sdk =>
      listAllPages(after => sdk.aiGateway.labs.list(i.instanceId, { limit: 100, after }))
    ),
  mutators: {}
});

export let useAiGatewayLabs = (instanceId: string | null | undefined) =>
  aiGatewayAllLabsLoader.use(instanceId ? { instanceId } : null);

export let aiGatewayProvidersLoader = createLoader({
  name: 'aiGatewayProviders',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayProvidersListQuery) =>
    withAuth(sdk => sdk.aiGateway.providers.list(i.instanceId, i)),
  mutators: {}
});

export let aiGatewayAllProvidersLoader = createLoader({
  name: 'aiGatewayAllProviders',
  parents: [],
  fetch: (i: { instanceId: string }) =>
    withAuth(sdk =>
      listAllPages(after => sdk.aiGateway.providers.list(i.instanceId, { limit: 100, after }))
    ),
  mutators: {}
});

export let useAiGatewayProviders = (instanceId: string | null | undefined) =>
  aiGatewayAllProvidersLoader.use(instanceId ? { instanceId } : null);

export let aiGatewayModelsLoader = createLoader({
  name: 'aiGatewayModels',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayModelsListQuery) =>
    withAuth(sdk => sdk.aiGateway.models.list(i.instanceId, i)),
  mutators: {}
});

export let useAiGatewayModels = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayModelsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayModelsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let aiGatewayModelLoader = createLoader({
  name: 'aiGatewayModel',
  parents: [],
  fetch: (i: { instanceId: string; modelId: string }) =>
    withAuth(sdk => sdk.aiGateway.models.get(i.instanceId, i.modelId)),
  mutators: {}
});

export let useAiGatewayModel = (
  instanceId: string | null | undefined,
  modelId: string | null | undefined
) => aiGatewayModelLoader.use(instanceId && modelId ? { instanceId, modelId } : null);

export let aiGatewayModelOfferingsLoader = createLoader({
  name: 'aiGatewayModelOfferings',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayModelOfferingsListQuery) =>
    withAuth(sdk => sdk.aiGateway.modelOfferings.list(i.instanceId, i)),
  mutators: {}
});

export let useAiGatewayModelOfferings = (
  instanceId: string | null | undefined,
  query: DashboardInstanceAiGatewayModelOfferingsListQuery | null
) =>
  aiGatewayModelOfferingsLoader.use(
    instanceId && query ? { instanceId, limit: 100, ...query } : null
  );

export let aiGatewayRoutePreviewLoader = createLoader({
  name: 'aiGatewayRoutePreview',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayRoutingPreviewBody) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.routing.preview(instanceId, body));
  },
  mutators: {}
});

export let useAiGatewayRoutePreview = (
  instanceId: string | null | undefined,
  body: DashboardInstanceAiGatewayRoutingPreviewBody | null
) => aiGatewayRoutePreviewLoader.use(instanceId && body ? { instanceId, ...body } : null);

export let useAiGatewayModelOfferingsList = (
  instanceId: string | null | undefined,
  query: DashboardInstanceAiGatewayModelOfferingsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayModelOfferingsLoader.use(
        instanceId && query ? { instanceId, ...pagination, ...query } : null
      ),
    JSON.stringify([instanceId, query])
  );
