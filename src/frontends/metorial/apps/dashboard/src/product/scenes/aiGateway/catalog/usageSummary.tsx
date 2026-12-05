import type { ChartSeries } from '@metorial/chart';
import {
  MetricChartCard,
  MetricsGrid,
  MetricTile,
  MetricTileGrid
} from '@metorial/metrics-page';
import { useAiGatewayUsageBreakdown, useAiGatewayUsageTimeline } from '@metorial/state';
import { Button, Spacer } from '@metorial/ui';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { toUsageQuery } from '../common/filter/params';
import { useGatewayRange, useGatewayRangeParams } from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import type { GatewayUsageFilter } from '../common/filter/types';
import {
  formatCount,
  formatDurationMs,
  formatPercent,
  formatTokens,
  formatUsd
} from '../common/format';
import { useGatewayLinks } from '../common/links';

let intervalMs: Record<string, number> = {
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
  '6h': 6 * 60 * 60_000,
  '1d': 24 * 60 * 60_000
};

let Actions = styled.div`
  display: flex;
  gap: 8px;
`;

export let GatewayScopedUsage = ({
  filter,
  hideInterval,
  hideTokens,
  children
}: {
  filter: GatewayUsageFilter;
  hideInterval?: boolean;
  hideTokens?: boolean;
  children?: (range: { from: Date; to: Date }) => React.ReactNode;
}) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let [query, setQuery] = useGatewayRangeParams();
  let range = useGatewayRange(query);
  let usageQuery = useMemo(() => toUsageQuery(filter, range), [JSON.stringify(filter), range]);

  let breakdown = useAiGatewayUsageBreakdown(access.instanceId, {
    ...usageQuery,
    limit: 1,
    compareToPrevious: true
  });
  let timeline = useAiGatewayUsageTimeline(access.instanceId, {
    ...usageQuery,
    interval: range.interval
  });

  let total = breakdown.data?.total;
  let buckets = timeline.data?.buckets ?? [];

  let requestSeries = useMemo<ChartSeries[]>(
    () => [
      {
        id: 'succeeded',
        name: 'Succeeded',
        color: 'blue',
        entries: buckets.map(bucket => ({ key: bucket.start, value: bucket.total.succeeded }))
      },
      {
        id: 'failed',
        name: 'Failed',
        color: 'red',
        entries: buckets.map(bucket => ({
          key: bucket.start,
          value: bucket.total.failed + bucket.total.rejected
        }))
      }
    ],
    [buckets]
  );

  let spendSeries = useMemo<ChartSeries[]>(
    () => [
      {
        id: 'spend',
        name: 'Spend',
        color: 'purple',
        style: 'area',
        entries: buckets.map(bucket => ({ key: bucket.start, value: bucket.total.costUsd }))
      }
    ],
    [buckets]
  );

  let failed = total ? total.failed + total.rejected : null;
  let chartProps = {
    domain: { from: range.from, to: range.to },
    intervalMs: timeline.data ? intervalMs[timeline.data.interval] : undefined,
    loading: timeline.isLoading,
    error: timeline.error?.message
  };

  return (
    <>
      <GatewayRangeToolbar
        value={query}
        onChange={setQuery}
        justify="between"
        hideInterval={hideInterval}
        end={
          <Actions>
            {access.canReadLogs && (
              <Link to={links.requestsFor(filter, query)}>
                <Button as="span" size="2" variant="outline">
                  View Requests
                </Button>
              </Link>
            )}
            <Link to={links.usageFor(filter, query)}>
              <Button as="span" size="2" variant="outline">
                Open in Usage
              </Button>
            </Link>
          </Actions>
        }
      />

      <Spacer height={16} />

      <MetricTileGrid>
        <MetricTile
          title="Requests"
          value={formatCount(total?.requests)}
          loading={breakdown.isLoading}
        />
        <MetricTile
          title="Spend"
          value={formatUsd(total?.costUsd)}
          loading={breakdown.isLoading}
        />
        {!hideTokens && (
          <MetricTile
            title="Tokens"
            value={formatTokens(total ? total.inputTokens + total.outputTokens : null)}
            context={
              total
                ? `${formatTokens(total.inputTokens)} in · ${formatTokens(total.outputTokens)} out`
                : undefined
            }
            loading={breakdown.isLoading}
          />
        )}
        <MetricTile
          title="Error Rate"
          value={formatPercent(total?.requests ? failed! / total.requests : null)}
          context={total ? `${formatCount(failed)} failed` : undefined}
          loading={breakdown.isLoading}
        />
        <MetricTile
          title="Time to First Token"
          value={formatDurationMs(total?.timeToFirstTokenMs.avg)}
          context="Average"
          loading={breakdown.isLoading}
        />
      </MetricTileGrid>

      <Spacer height={16} />

      <MetricsGrid>
        <MetricChartCard
          title="Requests"
          series={requestSeries}
          stacked
          valueFormatter={value => formatCount(value)}
          {...chartProps}
        />
        <MetricChartCard
          title="Spend"
          series={spendSeries}
          valueFormatter={value => formatUsd(value)}
          {...chartProps}
        />
      </MetricsGrid>

      {children?.(range)}
    </>
  );
};
