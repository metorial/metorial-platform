import { col, createDataList, type DataListEnrichResult, f } from '@metorial/data-list';
import { useAiGatewayTokens } from '@metorial/state';
import { RenderDate, Text } from '@metorial/ui';
import React, { useMemo } from 'react';
import { useInstanceContext } from '../../../lib/dataList';
import { entityFilters } from '../../entityFilters';
import { formatUsd } from '../common/format';
import { GatewayStatusBadge, getTokenStatus } from '../common/statusBadge';
import {
  defaultTokenStatuses,
  tokenStatusOptions,
  tokenTypeOptions,
  toTokenTypeQuery
} from './lib';
import {
  AllowedModels,
  type GatewayToken,
  TokenConsumer,
  TokenSecretPreview,
  useTokenUsage,
  useVirtualModelSlugs
} from './shared';

type TokenRow = GatewayToken & {
  spendUsd: number | null | undefined;
  virtualModelSlugs: Set<string>;
};

let Muted = ({ children }: { children: React.ReactNode }) => (
  <Text size="2" color="gray600">
    {children}
  </Text>
);

let useTokenRows = (
  items: GatewayToken[],
  { ctx }: { ctx: { instanceId?: string } }
): DataListEnrichResult<TokenRow> => {
  let ids = useMemo(() => items.map(item => item.id), [items]);
  let usage = useTokenUsage(ctx.instanceId, ids);
  let virtualModelSlugs = useVirtualModelSlugs(ctx.instanceId);

  let rows = useMemo(
    () =>
      items.map(item => ({
        ...item,
        spendUsd: usage.isLoading
          ? undefined
          : usage.error
            ? null
            : (usage.byToken.get(item.id)?.costUsd ?? 0),
        virtualModelSlugs
      })),
    [items, usage.byToken, usage.isLoading, usage.error, virtualModelSlugs]
  );

  return { items: rows };
};

let TokensList = createDataList('ai-gateway-tokens')
  .context(useInstanceContext)
  .filters((_props, ctx) => ({
    status: f.select('status', 'Status', tokenStatusOptions),
    type: f.select('type', 'Type', tokenTypeOptions),
    consumerId: f.entityOne(entityFilters.consumer(ctx.instanceId))
  }))
  .search('Search by name or consumer')
  .paginated<GatewayToken>(({ ctx, filters, search }) =>
    useAiGatewayTokens(ctx.instanceId, {
      order: 'desc',
      consumerId: filters.consumerId,
      hasConsumer: filters.consumerId ? undefined : toTokenTypeQuery(filters.type),
      status: filters.status ?? defaultTokenStatuses,
      search: search || undefined
    })
  )
  .enrich<TokenRow>(useTokenRows)
  .columns([
    col.name<TokenRow>({ header: 'Token', description: false }),
    col.custom<TokenRow>({
      id: 'secret',
      header: 'Secret',
      render: token => <TokenSecretPreview token={token} />
    }),
    col.custom<TokenRow>({
      id: 'consumer',
      header: 'Consumer',
      isDefault: false,
      render: token => <TokenConsumer consumer={token.consumer} />
    }),
    col.custom<TokenRow>({
      id: 'models',
      header: 'Models',
      isDefault: false,
      render: token => (
        <AllowedModels
          models={token.allowedModels}
          virtualModelSlugs={token.virtualModelSlugs}
        />
      )
    }),
    col.custom<TokenRow>({
      id: 'spend',
      header: 'Spend · 30d',
      render: token =>
        token.spendUsd === undefined ? (
          <Muted>…</Muted>
        ) : (
          <Text size="2">{formatUsd(token.spendUsd)}</Text>
        )
    }),
    col.custom<TokenRow>({
      id: 'lastUsed',
      header: 'Last Used',
      render: token =>
        token.lastUsedAt ? <RenderDate date={token.lastUsedAt} /> : <Muted>Never</Muted>
    }),
    col.custom<TokenRow>({
      id: 'expires',
      header: 'Expires',
      render: token =>
        token.expiresAt ? (
          <RenderDate date={token.expiresAt} format="date" />
        ) : (
          <Muted>Never</Muted>
        )
    }),
    col.custom<TokenRow>({
      id: 'status',
      header: 'Status',
      isDefault: false,
      render: token => <GatewayStatusBadge status={getTokenStatus(token)} />
    }),
    col.createdAt<TokenRow>({ isDefault: false }),
    col.id<TokenRow>({ header: 'Token ID' })
  ])
  .build();

export let TokensTable = ({ onOpen }: { onOpen: (tokenId: string) => void }) => (
  <TokensList
    onItemClick={token => onOpen(token.id)}
    emptyState={{
      initial: 'No tokens yet.',
      filtered: 'No tokens match these filters.',
      search: 'No tokens match this search.'
    }}
  />
);
