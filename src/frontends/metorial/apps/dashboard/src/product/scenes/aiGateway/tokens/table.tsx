import { col, createDataList, type DataListEnrichResult, f } from '@metorial/data-list';
import { useAiGatewayTokens } from '@metorial/state';
import { OptionToggle, RenderDate, Text, Tooltip } from '@metorial/ui';
import React, { useMemo } from 'react';
import { useInstanceContext } from '../../../lib/dataList';
import { formatRelativeTime } from '../../../lib/formatDate';
import { entityFilters } from '../../entityFilters';
import { formatUsd } from '../common/format';
import { GatewayStatusBadge, getTokenStatus } from '../common/statusBadge';
import { type TokenStatusFilter, tokenStatusFilters } from './lib';
import {
  AllowedModels,
  type GatewayToken,
  TokenConsumer,
  TokenLimitSummary,
  useTokenUsage,
  useVirtualModelSlugs
} from './shared';

type TokenRow = GatewayToken & {
  spendUsd: number | null | undefined;
  virtualModelSlugs: Set<string>;
};

type TokensListProps = { status: TokenStatusFilter };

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

let TokensList = createDataList<TokensListProps>('ai-gateway-tokens')
  .context(useInstanceContext)
  .filters((_props, ctx) => ({
    consumerId: f.entityOne(entityFilters.consumer(ctx.instanceId))
  }))
  .search('Search by name, prefix or consumer')
  .paginated<GatewayToken, TokensListProps>(({ ctx, filters, search, props }) => {
    return useAiGatewayTokens(ctx.instanceId, {
      order: 'desc',
      consumerId: filters.consumerId,
      status: props.status == 'all' ? undefined : props.status,
      search: search || undefined
    });
  })
  .enrich<TokenRow>(useTokenRows)
  .columns([
    col.twoLine<TokenRow>({
      id: 'token',
      header: 'Token',
      primary: token => token.name,
      secondary: token => (
        <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>{token.prefix}…</span>
      )
    }),
    col.custom<TokenRow>({
      id: 'consumer',
      header: 'Consumer',
      render: token => <TokenConsumer consumer={token.consumer} />
    }),
    col.custom<TokenRow>({
      id: 'models',
      header: 'Models',
      render: token => (
        <AllowedModels
          models={token.allowedModels}
          virtualModelSlugs={token.virtualModelSlugs}
        />
      )
    }),
    col.custom<TokenRow>({
      id: 'limit',
      header: 'Limit',
      render: token => <TokenLimitSummary limits={token.limits} />
    }),
    col.custom<TokenRow>({
      id: 'spend',
      header: 'Spend · 30d',
      render: token => (
        <Text size="2" color={token.spendUsd === undefined ? 'gray600' : undefined}>
          {token.spendUsd === undefined ? '…' : formatUsd(token.spendUsd)}
        </Text>
      )
    }),
    col.custom<TokenRow>({
      id: 'lastUsed',
      header: 'Last Used',
      render: token => {
        if (!token.lastUsedAt) {
          return (
            <Text size="2" color="gray600">
              Never
            </Text>
          );
        }

        let label = (
          <Text as="span" size="2">
            {formatRelativeTime(token.lastUsedAt)}
          </Text>
        );

        return token.lastUsedUserAgent ? (
          <Tooltip content={token.lastUsedUserAgent}>
            <span>{label}</span>
          </Tooltip>
        ) : (
          label
        );
      }
    }),
    col.custom<TokenRow>({
      id: 'expires',
      header: 'Expires',
      render: token =>
        token.expiresAt ? (
          <RenderDate date={token.expiresAt} format="date" />
        ) : (
          <Text size="2" color="gray600">
            Never
          </Text>
        )
    }),
    col.custom<TokenRow>({
      id: 'status',
      header: 'Status',
      render: token => <GatewayStatusBadge status={getTokenStatus(token)} />
    }),
    col.createdAt<TokenRow>({ isDefault: false }),
    col.id<TokenRow>({ header: 'Token ID' })
  ])
  .build();

export let TokensTable = ({
  status,
  onStatusChange,
  selectedTokenId,
  onOpen
}: {
  status: TokenStatusFilter;
  onStatusChange: (status: TokenStatusFilter) => void;
  selectedTokenId: string | null;
  onOpen: (tokenId: string) => void;
}) => (
  <TokensList
    status={status}
    selectedItemId={selectedTokenId ?? undefined}
    onItemClick={token => onOpen(token.id)}
    emptyState={{
      initial: status == 'all' ? 'No tokens yet.' : `No ${status} tokens.`,
      filtered: 'No tokens match these filters.',
      search: 'No tokens match this search.'
    }}
    toolbarEnd={
      <OptionToggle
        ariaLabel="Token status"
        size="2"
        itemMinWidth={72}
        items={tokenStatusFilters}
        value={status}
        onChange={value => onStatusChange(value as TokenStatusFilter)}
      />
    }
  />
);
