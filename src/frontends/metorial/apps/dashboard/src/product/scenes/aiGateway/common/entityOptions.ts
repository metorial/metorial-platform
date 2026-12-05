import {
  aiGatewayModelsLoader,
  aiGatewayProviderConnectionsLoader,
  useAiGatewayProviders,
  aiGatewayTokensLoader,
  aiGatewayVirtualModelsLoader,
  consumersLoader,
  organizationMembersLoader
} from '@metorial/state';
import { useMemo } from 'react';

export type GatewayEntityOption = {
  id: string;
  label: string;
  description?: string;
  slug?: string;
};

export type GatewayEntityOptions = {
  items: GatewayEntityOption[];
  isLoading: boolean;
};

type Id = string | null | undefined;

export let gatewayRecentLimit = 100;

let searchLimit = 50;

export let metorialConnectionOption: GatewayEntityOption = {
  id: 'metorial',
  label: 'Metorial Models',
  description: 'Billed through Metorial'
};

let clean = (search: string | undefined) => search?.trim() || undefined;

export let filterGatewayOptions = (
  items: GatewayEntityOption[],
  opts: { search?: string; ids?: string[] } = {}
) => {
  let ids = opts.ids?.length ? new Set(opts.ids) : undefined;
  let search = clean(opts.search)?.toLowerCase();

  return items.filter(item => {
    if (ids && !ids.has(item.id)) return false;
    if (!search) return true;

    return [item.label, item.description, item.slug, item.id].some(value =>
      value?.toLowerCase().includes(search)
    );
  });
};

export let useGatewayTokenOptions = (instanceId: Id): GatewayEntityOptions => {
  let tokens = aiGatewayTokensLoader.use(
    instanceId ? { instanceId, limit: gatewayRecentLimit } : null
  );

  return useMemo(
    () => ({
      isLoading: tokens.isLoading,
      items: (tokens.data?.items ?? []).map(token => ({
        id: token.id,
        label: token.name,
        description: [`${token.prefix}…`, token.consumer?.name].filter(Boolean).join(' · ')
      }))
    }),
    [tokens.data, tokens.isLoading]
  );
};

export let useGatewayConnectionOptions = (
  instanceId: Id,
  opts: { includeMetorial?: boolean; provider?: string } = {}
): GatewayEntityOptions => {
  let connections = aiGatewayProviderConnectionsLoader.use(
    instanceId ? { instanceId, limit: gatewayRecentLimit, provider: opts.provider } : null
  );

  return useMemo(
    () => ({
      isLoading: connections.isLoading,
      items: [
        ...(opts.includeMetorial ? [metorialConnectionOption] : []),
        ...(connections.data?.items ?? [])
          .filter(connection => !connection.deletedAt)
          .map(connection => ({
            id: connection.id,
            label: connection.name,
            description: connection.provider.name,
            slug: connection.provider.slug
          }))
      ]
    }),
    [connections.data, connections.isLoading, opts.includeMetorial]
  );
};

export let useGatewayProviderOptions = (instanceId: Id): GatewayEntityOptions => {
  let providers = useAiGatewayProviders(instanceId);

  return useMemo(
    () => ({
      isLoading: providers.isLoading,
      items: (providers.data?.items ?? [])
        .map(provider => ({ id: provider.slug, label: provider.name, slug: provider.slug }))
        .sort((a, b) => a.label.localeCompare(b.label))
    }),
    [providers.data, providers.isLoading]
  );
};

let useVirtualModels = (instanceId: Id) =>
  aiGatewayVirtualModelsLoader.use(
    instanceId ? { instanceId, limit: gatewayRecentLimit } : null
  );

export let useGatewayVirtualModelOptions = (
  instanceId: Id,
  opts: { value?: 'id' | 'slug' } = {}
): GatewayEntityOptions => {
  let virtualModels = useVirtualModels(instanceId);
  let bySlug = opts.value == 'slug';

  return useMemo(
    () => ({
      isLoading: virtualModels.isLoading,
      items: (virtualModels.data?.items ?? [])
        .filter(virtualModel => !virtualModel.deletedAt)
        .map(virtualModel => ({
          id: bySlug ? virtualModel.slug : virtualModel.id,
          label: virtualModel.name,
          description: virtualModel.slug,
          slug: virtualModel.slug
        }))
    }),
    [virtualModels.data, virtualModels.isLoading, bySlug]
  );
};

export let useGatewayRuleOptions = (instanceId: Id): GatewayEntityOptions => {
  let virtualModels = useVirtualModels(instanceId);

  return useMemo(
    () => ({
      isLoading: virtualModels.isLoading,
      items: (virtualModels.data?.items ?? []).flatMap(virtualModel =>
        (virtualModel.currentVersion?.definition.rules ?? []).map(rule => ({
          id: `${virtualModel.id}:${rule.id}`,
          label: `${virtualModel.slug} · ${rule.id}`,
          description: rule.description ?? undefined
        }))
      )
    }),
    [virtualModels.data, virtualModels.isLoading]
  );
};

export let useGatewayModelOptions = (
  instanceId: Id,
  opts: { search?: string; slugs?: string[] } = {}
): GatewayEntityOptions => {
  let search = clean(opts.search);
  let lookup = !!opts.slugs?.length;

  let models = aiGatewayModelsLoader.use(
    instanceId
      ? {
          instanceId,
          search: lookup ? undefined : search,
          limit: lookup ? 100 : searchLimit,
          orderBy: 'recommended',
          order: 'desc'
        }
      : null
  );
  let slugsKey = opts.slugs?.join(',');

  return useMemo(() => {
    let items: GatewayEntityOption[] = (models.data?.items ?? []).map(model => ({
      id: model.slug,
      label: model.name,
      description: model.lab.name,
      slug: model.slug
    }));

    if (slugsKey) {
      let slugs = slugsKey.split(',');
      let known = new Map(items.map(item => [item.id, item]));
      items = slugs.map(slug => known.get(slug) ?? { id: slug, label: slug, slug });
    }

    return { items, isLoading: models.isLoading };
  }, [models.data, models.isLoading, slugsKey]);
};

export let useGatewayConsumerOptions = (
  instanceId: Id,
  opts: { search?: string; ids?: string[] } = {}
): GatewayEntityOptions => {
  let ids = opts.ids?.length ? opts.ids : undefined;
  let consumers = consumersLoader.use(
    instanceId
      ? {
          instanceId,
          search: ids ? undefined : clean(opts.search),
          id: ids,
          limit: ids ? ids.length : searchLimit
        }
      : null
  );

  return useMemo(
    () => ({
      isLoading: consumers.isLoading,
      items: (consumers.data?.items ?? []).map(consumer => ({
        id: consumer.id,
        label: consumer.name || consumer.email,
        description: consumer.name ? consumer.email : undefined
      }))
    }),
    [consumers.data, consumers.isLoading]
  );
};

export let useGatewayMemberOptions = (
  organizationId: Id,
  opts: { search?: string } = {}
): GatewayEntityOptions => {
  let members = organizationMembersLoader.use(
    organizationId ? { organizationId, search: clean(opts.search), limit: searchLimit } : null
  );

  return useMemo(
    () => ({
      isLoading: members.isLoading,
      items: (members.data?.items ?? [])
        .filter(member => member.status == 'active' && member.actor.type == 'member')
        .map(member => ({
          id: member.id,
          label: member.actor.name,
          description: member.actor.email ?? undefined
        }))
    }),
    [members.data, members.isLoading]
  );
};
