import type { DashboardInstanceAiGatewayModelsListQuery } from '@metorial/dashboard-sdk';
import { col, createDataList, defineFilter, f, getListFilterValue } from '@metorial/data-list';
import { useAiGatewayLabs, useAiGatewayModels, useAiGatewayProviders } from '@metorial/state';
import { Text, theme } from '@metorial/ui';
import React, { useMemo } from 'react';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { formatContext, formatPricePerMillion } from '../common/format';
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

export type CatalogSort = 'recommended' | 'name' | 'price' | 'context' | 'newest';

type CatalogLab = { slug: string; name: string; logoUrl: string | null };

type CatalogProps = {
  labFilter: { items: CatalogLab[] };
  providerFilter: { options: { id: string; label: string }[] };
};

let sortQueries: Record<
  CatalogSort,
  Pick<DashboardInstanceAiGatewayModelsListQuery, 'orderBy' | 'order'>
> = {
  recommended: { orderBy: 'recommended', order: 'desc' },
  name: { orderBy: 'name', order: 'asc' },
  price: { orderBy: 'input_price', order: 'asc' },
  context: { orderBy: 'context', order: 'desc' },
  newest: { orderBy: 'released', order: 'desc' }
};

let toSortQuery = (sort: string | undefined) =>
  sort && sort in sortQueries ? sortQueries[sort as CatalogSort] : sortQueries.recommended;

let sortItems: { id: CatalogSort; label: string }[] = [
  { id: 'recommended', label: 'Recommended' },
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
  { id: 'other', label: 'Other' }
] as const;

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

let rank = (slug: string) => {
  let index = featuredLabSlugs.indexOf(slug);
  return index == -1 ? featuredLabSlugs.length : index;
};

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
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
  color: ${theme.colors.gray600};
  white-space: nowrap;
`;

let ModelServedBy = ({ model }: { model: CatalogModel }) => (
  <ServedByStack providers={getModelAvailability(model)?.providers ?? []} />
);

let ModelCardFooter = ({ model }: { model: CatalogModel }) => {
  let inputPrice = model.pricing?.input;

  return (
    <CardFooter>
      <CardStats>
        <span>{formatContext(model.contextWindow)} context</span>
        {typeof inputPrice == 'number' && (
          <>
            <span aria-hidden>·</span>
            <span>{formatPricePerMillion(inputPrice, { withUnit: true })} in</span>
          </>
        )}
      </CardStats>
      <AvailabilityBadge model={model} />
    </CardFooter>
  );
};

let ModelCatalogDataList = createDataList<CatalogProps>('ai-gateway-models')
  .context(useInstanceContext)
  .filters(props => ({
    lab: defineFilter<string[] | undefined>(
      {
        id: 'lab',
        fields: ['lab'],
        label: 'Lab',
        description: 'Filter by lab',
        type: 'select',
        options: props.labFilter.items.map(lab => ({
          id: lab.slug,
          label: lab.name,
          icon: <LabLogo lab={lab} size={20} />
        })),
        highlight: { label: 'Labs' }
      },
      getListFilterValue
    ),
    kind: f.select('kind', 'Kind', kindItems, { defaultValue: ['chat'] }),
    capability: f.select('capability', 'Capability', capabilityOptions),
    inputModality: f.select('input', 'Input', inputOptions),
    provider: f.select('provider', 'Provider', props.providerFilter.options),
    available: f.select('available', 'Availability', availabilityOptions)
  }))
  .search('Search models…')
  .sort(sortItems, { default: 'recommended' })
  .paginated(({ ctx, filters, search, sort, limit }) =>
    useAiGatewayModels(ctx.instanceId, {
      ...toSortQuery(sort),
      lab: filters.lab,
      kind: filters.kind,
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

export let ModelCatalog = () => {
  let { instanceId } = useInstanceContext();
  let labs = useAiGatewayLabs(instanceId);
  let providers = useAiGatewayProviders(instanceId);

  let providerFilter = useMemo(
    () => ({
      options: (providers.data?.items ?? [])
        .filter(provider => provider.kind != 'decision')
        .map(provider => ({ id: provider.slug, label: provider.name }))
    }),
    [providers.data]
  );

  let labFilter = useMemo(
    () => ({
      items: (labs.data?.items ?? [])
        .filter(lab => lab.status != 'retired')
        .sort((a, b) => rank(a.slug) - rank(b.slug) || a.name.localeCompare(b.name))
        .map(lab => ({ slug: lab.slug, name: lab.name, logoUrl: lab.logoUrl ?? null }))
    }),
    [labs.data]
  );

  return (
    <ModelCatalogDataList
      labFilter={labFilter}
      providerFilter={providerFilter}
      emptyState={{
        initial: 'No models in the catalog yet.',
        filtered: 'No models match these filters.',
        search: 'No models match your search.'
      }}
    />
  );
};
