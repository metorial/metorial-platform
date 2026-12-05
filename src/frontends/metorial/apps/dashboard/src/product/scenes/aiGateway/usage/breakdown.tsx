import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayUsageBreakdown } from '@metorial/state';
import { Button, Flex, OptionToggle, Progress, Select, Spacer, Text } from '@metorial/ui';
import { Table } from '@metorial/ui-product';
import { RiKey2Line } from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { useGatewayConnectionOptions } from '../common/entityOptions';
import { toUsageQuery } from '../common/filter/params';
import type { GatewayUsageFilter } from '../common/filter/types';
import {
  formatCount,
  formatDurationMs,
  formatPercent,
  formatTokens,
  formatUsd
} from '../common/format';
import { ProviderLogo, VirtualModelIcon } from '../common/logos';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';
import { GatewayCard, GatewayCardEmpty } from './card';
import { useSearchParamOption } from './params';
import {
  describeGroupKey,
  errorRate,
  filterForGroupKey,
  gatewayNoneKey,
  gatewayOtherKey,
  gatewayPlaygroundTokenKey,
  totalTokens,
  type GatewayBreakdownGroup,
  type GatewayBreakdownRow
} from './series';

let pageSize = 25;

let expandedSize = 100;

let groups: { id: GatewayBreakdownGroup; label: string }[] = [
  { id: 'model', label: 'Model' },
  { id: 'token', label: 'Token' },
  { id: 'consumer', label: 'Consumer' },
  { id: 'virtual_model', label: 'Virtual Model' },
  { id: 'rule', label: 'Rule' },
  { id: 'provider', label: 'Provider' },
  { id: 'provider_connection', label: 'Connection' },
  { id: 'status', label: 'Status' },
  { id: 'error_code', label: 'Error Code' },
  { id: 'source', label: 'Source' }
];

let orders = [
  { id: 'cost', label: 'Spend' },
  { id: 'requests', label: 'Requests' }
] as const;

let groupIds = groups.map(group => group.id);

let orderIds = orders.map(order => order.id);

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
`;

let Muted = ({ children }: { children: React.ReactNode }) => (
  <Text as="span" size="2" color="gray600">
    {children}
  </Text>
);

let isPlaceholder = (key: string | null) =>
  key === null || key == gatewayNoneKey || key == gatewayOtherKey;

let RowName = ({
  group,
  row,
  connectionProviders
}: {
  group: GatewayBreakdownGroup;
  row: Pick<GatewayBreakdownRow, 'key' | 'label'>;
  connectionProviders: Map<string, string>;
}) => {
  let label = describeGroupKey(group, row.key, row.label);
  if (isPlaceholder(row.key)) return <Muted>{label}</Muted>;

  let key = row.key!;

  switch (group) {
    case 'model':
      return <ModelChip slug={key} name={row.label} />;
    case 'provider':
      return (
        <Flex align="center" gap={8}>
          <ProviderLogo provider={key} />
          <Text as="span" size="2">
            {label}
          </Text>
        </Flex>
      );
    case 'provider_connection':
      return (
        <Flex align="center" gap={8}>
          <ProviderLogo provider={connectionProviders.get(key) ?? key} />
          <Text as="span" size="2">
            {label}
          </Text>
        </Flex>
      );
    case 'token':
      return (
        <Flex align="center" gap={8}>
          <RiKey2Line size={16} />
          <Text as="span" size="2">
            {key == gatewayPlaygroundTokenKey ? 'Playground' : label}
          </Text>
        </Flex>
      );
    case 'virtual_model':
      return (
        <Flex align="center" gap={8}>
          <VirtualModelIcon />
          <Mono>{label}</Mono>
        </Flex>
      );
    case 'rule':
    case 'error_code':
      return <Mono>{label}</Mono>;
    case 'status':
      return <GatewayStatusBadge status={key} size="1" />;
    default:
      return (
        <Text as="span" size="2">
          {label}
        </Text>
      );
  }
};

let Share = ({ share }: { share: number | null }) =>
  share === null ? (
    <Muted>—</Muted>
  ) : (
    <Flex align="center" gap={10}>
      <Progress value={share} max={1} aria-label="Share of spend" style={{ width: 64 }} />
      <Text as="span" size="2">
        {formatPercent(share, { precision: 0 })}
      </Text>
    </Flex>
  );

let Duration = ({ latency }: { latency: GatewayBreakdownRow['latencyMs'] }) => (
  <Flex direction="column" gap={2}>
    <Text as="span" size="2">
      {formatDurationMs(latency.avg)}
    </Text>
    {latency.p95 !== null ? (
      <Text as="span" size="1" color="gray600">
        p95 {formatDurationMs(latency.p95)}
      </Text>
    ) : null}
  </Flex>
);

let ErrorRate = ({
  row
}: {
  row: Pick<GatewayBreakdownRow, 'requests' | 'failed' | 'rejected'>;
}) => {
  let rate = errorRate(row);

  return (
    <Text as="span" size="2" color={rate ? 'red700' : 'gray700'}>
      {formatPercent(rate)}
    </Text>
  );
};

let BreakdownTable = ({
  instanceId,
  filter,
  range,
  group,
  order,
  onFilter
}: {
  instanceId: string;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  group: GatewayBreakdownGroup;
  order: (typeof orderIds)[number];
  onFilter: (extra: GatewayUsageFilter) => void;
}) => {
  let [limit, setLimit] = useState(pageSize);
  let connections = useGatewayConnectionOptions(
    group == 'provider_connection' ? instanceId : null,
    { includeMetorial: true }
  );
  let connectionProviders = new Map(
    connections.items.map(item => [item.id, item.slug ?? item.id] as const)
  );

  let breakdown = useAiGatewayUsageBreakdown(instanceId, {
    ...toUsageQuery(filter, range),
    groupBy: group,
    orderBy: order,
    limit
  });

  return renderWithLoader({ breakdown })(({ breakdown }) => {
    let { rows, other, total } = breakdown.data;
    if (!rows.length) return <GatewayCardEmpty>No requests in this range.</GatewayCardEmpty>;

    let share = (cost: number) => (total.costUsd > 0 ? cost / total.costUsd : null);
    let cells = (name: React.ReactNode, row: Omit<GatewayBreakdownRow, 'key' | 'label'>) => [
      name,
      formatCount(row.requests),
      formatTokens(totalTokens(row)),
      formatUsd(row.costUsd),
      <Share key="share" share={share(row.costUsd)} />,
      <ErrorRate key="errors" row={row} />,
      <Duration key="duration" latency={row.latencyMs} />
    ];

    return (
      <>
        <Table
          transparentHeader
          headers={['Name', 'Requests', 'Tokens', 'Spend', 'Share', 'Error Rate', 'Duration']}
          data={[
            ...rows.map(row => {
              let extra = filterForGroupKey(group, row.key);
              let name = (
                <RowName
                  key="name"
                  group={group}
                  row={row}
                  connectionProviders={connectionProviders}
                />
              );

              return extra
                ? { data: cells(name, row), onClick: () => onFilter(extra) }
                : cells(name, row);
            }),
            ...(other ? [cells(<Muted key="name">Other</Muted>, other)] : [])
          ]}
        />

        {rows.length >= limit && limit < expandedSize ? (
          <>
            <Spacer height={10} />
            <Flex justify="center">
              <Button size="1" variant="outline" onClick={() => setLimit(expandedSize)}>
                Show More
              </Button>
            </Flex>
          </>
        ) : null}
      </>
    );
  });
};

export let GatewayUsageBreakdown = ({
  instanceId,
  filter,
  range,
  onFilter
}: {
  instanceId: string;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  onFilter: (extra: GatewayUsageFilter) => void;
}) => {
  let [group, setGroup] = useSearchParamOption('group', groupIds, 'model');
  let [order, setOrder] = useSearchParamOption('order', orderIds, 'cost');

  return (
    <GatewayCard
      title="Breakdown"
      description="Click a row to filter the page by it. Share is of total spend."
      actions={
        <>
          <Flex align="center" gap={8}>
            <Text as="span" size="1" weight="medium" color="gray600">
              Group by
            </Text>
            <div style={{ width: 150 }}>
              <Select
                size="1"
                label="Group by"
                hideLabel
                value={group}
                onChange={value => setGroup(value as GatewayBreakdownGroup)}
                items={groups}
              />
            </div>
          </Flex>

          <OptionToggle
            size="1"
            itemMinWidth={0}
            ariaLabel="Order by"
            items={orders.map(item => ({ id: item.id, label: item.label }))}
            value={order}
            onChange={value => setOrder(value as (typeof orderIds)[number])}
          />
        </>
      }
    >
      <BreakdownTable
        key={`${group}:${order}`}
        instanceId={instanceId}
        filter={filter}
        range={range}
        group={group}
        order={order}
        onFilter={onFilter}
      />
    </GatewayCard>
  );
};
