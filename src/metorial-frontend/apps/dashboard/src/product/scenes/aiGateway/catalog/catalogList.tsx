import type { DashboardInstanceAiGatewayModelsListQuery } from '@metorial/dashboard-sdk';
import { col, createDataList, f } from '@metorial/data-list';
import { useAiGatewayLabs, useAiGatewayModels, useAiGatewayProviders } from '@metorial/state';
import { Button, Combobox, OptionToggle, Select, Text, theme } from '@metorial/ui';
import React, { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { formatContext } from '../common/format';
import { modelHref } from '../common/links';
import { LabLogo } from '../common/logos';
import {
  AvailabilityBadge,
  CapabilityIcons,
  ModelPriceText,
  ModelSlug,
  ModelStatusBadges,
  ServedByStack
} from './modelDisplay';
import { getModelAvailability, type GatewayModel } from './model';

type CatalogModel = GatewayModel;

export type CatalogSort = 'name' | 'price' | 'context' | 'newest';

type CatalogProps = {
  lab?: string;
  kind?: string;
  sort: CatalogSort;
  providerFilter: { options: { id: string; label: string }[] };
};

let catalogParams = { lab: 'lab', kind: 'kind', sort: 'sort' };

let defaultKind = 'chat';

let allKinds = 'all';

let sortQueries: Record<
  CatalogSort,
  Pick<DashboardInstanceAiGatewayModelsListQuery, 'orderBy' | 'order'>
> = {
  name: { orderBy: 'name', order: 'asc' },
  price: { orderBy: 'input_price', order: 'asc' },
  context: { orderBy: 'context', order: 'desc' },
  newest: { orderBy: 'released', order: 'desc' }
};

let sortItems: { id: CatalogSort; label: string }[] = [
  { id: 'name', label: 'Name' },
  { id: 'price', label: 'Price' },
  { id: 'context', label: 'Context' },
  { id: 'newest', label: 'Newest' }
];

let kindItems = [
  { id: 'chat', label: 'Chat' },
  { id: 'embedding', label: 'Embedding' },
  { id: 'reranking', label: 'Reranking' },
  { id: 'image', label: 'Image' },
  { id: 'video', label: 'Video' },
  { id: 'speech', label: 'Speech' },
  { id: 'transcription', label: 'Transcription' },
  { id: 'realtime', label: 'Realtime' },
  { id: 'audio', label: 'Audio' },
  { id: 'other', label: 'Other' },
  { id: allKinds, label: 'All Kinds' }
];

let capabilityOptions = [
  { id: 'tools', label: 'Tool Calling' },
  { id: 'structured_output', label: 'Structured Output' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'prompt_caching', label: 'Prompt Caching' },
  { id: 'attachments', label: 'Attachments' },
  { id: 'temperature', label: 'Temperature' }
] as const;

let inputOptions = [
  { id: 'text', label: 'Text' },
  { id: 'image', label: 'Images' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'file', label: 'Files' }
] as const;

let availabilityOptions = [
  { id: 'available', label: 'Available' },
  { id: 'unavailable', label: 'Not Available' }
] as const;

let toAvailable = (values: ('available' | 'unavailable')[] | undefined) =>
  values?.length == 1 ? values[0] == 'available' : undefined;

let NameCell = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

let NameText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

let NameLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
`;

let CardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
`;

let CardStats = styled.div`
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: ${theme.colors.gray600};
`;

let ModelServedBy = ({ model }: { model: CatalogModel }) => (
  <ServedByStack providers={getModelAvailability(model)?.providers ?? []} />
);

let ModelCardFooter = ({ model }: { model: CatalogModel }) => (
  <CardFooter>
    <CardStats>
      <span>{formatContext(model.contextWindow)} context</span>
      <span>
        <ModelPriceText model={model} direction="input" /> in
      </span>
    </CardStats>
    <AvailabilityBadge model={model} />
  </CardFooter>
);

let ModelCatalogDataList = createDataList<CatalogProps>('ai-gateway-models')
  .context(useInstanceContext)
  .filters(props => ({
    capability: f.select('capability', 'Capability', capabilityOptions),
    inputModality: f.select('input', 'Input', inputOptions),
    provider: f.select('provider', 'Provider', props.providerFilter.options),
    available: f.select('available', 'Availability', availabilityOptions)
  }))
  .search('Search models…')
  .paginated(({ props, ctx, filters, search, limit }) =>
    useAiGatewayModels(ctx.instanceId, {
      ...sortQueries[props.sort],
      lab: props.lab,
      kind: props.kind,
      search,
      capability: filters.capability,
      inputModality: filters.inputModality,
      provider: filters.provider,
      available: toAvailable(filters.available),
      limit
    })
  )
  .columns([
    col.custom<CatalogModel>({
      id: 'model',
      header: 'Model',
      render: row => (
        <NameCell>
          <LabLogo lab={row.lab} size={28} />
          <NameText>
            <NameLine>
              <Text size="2" weight="strong">
                {row.name}
              </Text>
              <ModelStatusBadges model={row} />
            </NameLine>
            <ModelSlug slug={row.slug} />
          </NameText>
        </NameCell>
      )
    }),
    col.text<CatalogModel>({
      id: 'context',
      header: 'Context',
      get: row => formatContext(row.contextWindow)
    }),
    col.custom<CatalogModel>({
      id: 'input',
      header: 'Input / 1M',
      render: row => <ModelPriceText model={row} direction="input" />
    }),
    col.custom<CatalogModel>({
      id: 'output',
      header: 'Output / 1M',
      render: row => <ModelPriceText model={row} direction="output" />
    }),
    col.custom<CatalogModel>({
      id: 'capabilities',
      header: 'Capabilities',
      render: row => <CapabilityIcons model={row} />
    }),
    col.custom<CatalogModel>({
      id: 'servedBy',
      header: 'Served By',
      render: row => <ModelServedBy model={row} />
    }),
    col.custom<CatalogModel>({
      id: 'availability',
      header: 'Availability',
      render: row => <AvailabilityBadge model={row} />
    })
  ])
  .link((row, _props, ctx) => modelHref(ctx, row.slug))
  .item(row => ({
    title: row.name,
    description: row.description ?? row.slug,
    icon: <LabLogo lab={row.lab} size={28} />,
    badges: <ModelStatusBadges model={row} />,
    footer: <ModelCardFooter model={row} />,
    height: 200
  }))
  .layouts(['table', 'grid'], { default: 'table', gridWidth: '300px' })
  .build();

let LabChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 16px;
`;

let MoreLabs = styled.div`
  width: 200px;
`;

let featuredLabSlugs = [
  'openai',
  'anthropic',
  'google',
  'meta',
  'mistral',
  'xai',
  'deepseek',
  'qwen',
  'cohere',
  'amazon',
  'microsoft'
];

let Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

let KindSelect = styled.div`
  width: 160px;
`;

export let useCatalogParams = () => {
  let [params, setParams] = useSearchParams();

  let lab = params.get(catalogParams.lab) ?? undefined;
  let kind = params.get(catalogParams.kind) ?? defaultKind;
  let sortParam = params.get(catalogParams.sort) as CatalogSort | null;
  let sort: CatalogSort = sortParam && sortParam in sortQueries ? sortParam : 'name';

  let set = useCallback(
    (key: keyof typeof catalogParams, value: string | null) =>
      setParams(
        current => {
          let next = new URLSearchParams(current);
          if (value === null) next.delete(catalogParams[key]);
          else next.set(catalogParams[key], value);
          next.delete('before');
          next.delete('after');
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  return { lab, kind, sort, set };
};

let rank = (slug: string) => {
  let index = featuredLabSlugs.indexOf(slug);
  return index == -1 ? featuredLabSlugs.length : index;
};

export let ModelCatalog = () => {
  let { instanceId } = useInstanceContext();
  let labs = useAiGatewayLabs(instanceId);
  let providers = useAiGatewayProviders(instanceId);
  let { lab, kind, sort, set } = useCatalogParams();

  let providerFilter = useMemo(
    () => ({
      options: (providers.data?.items ?? [])
        .filter(provider => provider.kind != 'decision')
        .map(provider => ({ id: provider.slug, label: provider.name }))
    }),
    [providers.data]
  );

  let activeLabs = (labs.data?.items ?? []).filter(item => item.status != 'retired');
  let chipLabs = activeLabs
    .filter(item => featuredLabSlugs.includes(item.slug) || item.slug == lab)
    .sort((a, b) => rank(a.slug) - rank(b.slug));
  let labItems = useMemo(
    () => activeLabs.map(item => ({ id: item.slug, label: item.name, keywords: [item.slug] })),
    [labs.data]
  );

  return (
    <>
      {activeLabs.length > 0 && (
        <LabChips role="group" aria-label="Lab">
          <Button
            size="1"
            variant={lab ? 'outline' : 'soft'}
            aria-pressed={!lab}
            onClick={() => set('lab', null)}
          >
            All Labs
          </Button>

          {chipLabs.map(item => (
            <Button
              key={item.id}
              size="1"
              variant={lab == item.slug ? 'soft' : 'outline'}
              aria-pressed={lab == item.slug}
              iconLeft={<LabLogo lab={item} size={20} />}
              onClick={() => set('lab', lab == item.slug ? null : item.slug)}
            >
              {item.name}
            </Button>
          ))}

          {activeLabs.length > chipLabs.length && (
            <MoreLabs>
              <Combobox
                size="1"
                label="Lab"
                hideLabel
                placeholder={`All ${activeLabs.length} Labs…`}
                items={labItems}
                value={null}
                onChange={value => value && set('lab', value)}
              />
            </MoreLabs>
          )}
        </LabChips>
      )}

      <ModelCatalogDataList
        lab={lab}
        kind={kind == allKinds ? undefined : kind}
        sort={sort}
        providerFilter={providerFilter}
        toolbarEnd={
          <Toolbar>
            <KindSelect>
              <Select
                size="2"
                label="Kind"
                hideLabel
                items={kindItems}
                value={kind}
                onChange={value => set('kind', value == defaultKind ? null : value)}
              />
            </KindSelect>

            <OptionToggle
              size="2"
              ariaLabel="Sort"
              itemMinWidth={0}
              items={sortItems}
              value={sort}
              onChange={value => set('sort', value == 'name' ? null : value)}
            />
          </Toolbar>
        }
        emptyState={{
          initial: 'No models of this kind in the catalog yet.',
          filtered: 'No models match these filters.',
          search: 'No models match your search.'
        }}
      />
    </>
  );
};
