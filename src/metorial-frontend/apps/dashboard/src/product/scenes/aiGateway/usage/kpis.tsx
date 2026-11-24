import type { ChartSeries } from '@metorial/chart';
import { MetricTile } from '@metorial/metrics-page';
import { useAiGatewayUsageBreakdown, useAiGatewayUsageTimeline } from '@metorial/state';
import { Text } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';
import type { GatewayInterval } from '../common/filter/range';
import { toUsageQuery } from '../common/filter/params';
import type { GatewayUsageFilter } from '../common/filter/types';
import {
  formatCount,
  formatDurationMs,
  formatPercent,
  formatTokens,
  formatUsd
} from '../common/format';
import {
  cacheReadShare,
  describeRequestRate,
  errorRate,
  formatDelta,
  getDelta,
  totalTokens,
  type GatewayBucket,
  type GatewayDelta,
  type GatewayTimeline
} from './series';

export type GatewayKpi = 'spend' | 'requests' | 'tokens' | 'errorRate' | 'duration';

let Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
`;

let toneColors = { good: 'green900', bad: 'red700', neutral: 'gray700' } as const;

let Delta = ({ delta }: { delta: GatewayDelta | null }) =>
  delta ? (
    <Text as="span" size="1" weight="strong" color={toneColors[delta.tone]}>
      {formatDelta(delta)}
    </Text>
  ) : null;

let Context = ({
  delta,
  children
}: {
  delta: GatewayDelta | null;
  children?: React.ReactNode;
}) => (
  <>
    <Delta delta={delta} />
    {delta && children ? ' · ' : null}
    {children}
  </>
);

let sparkline = (
  timeline: GatewayTimeline | null | undefined,
  name: string,
  value: (bucket: GatewayBucket) => number | null,
  valueFormatter: (value: number) => string
) => {
  if (!timeline) return undefined;

  let series: ChartSeries[] = [
    {
      id: 'value',
      name,
      color: 'blue',
      entries: timeline.buckets.map(bucket => ({ key: bucket.start, value: value(bucket) }))
    }
  ];

  return {
    series,
    xAxis: 'time' as const,
    domain: { from: timeline.from, to: timeline.to },
    yMin: 0,
    valueFormatter
  };
};

export let useGatewayTimeline = (opts: {
  instanceId: string | null | undefined;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  interval?: GatewayInterval;
  groupBy?: GatewayTimeline['groupBy'];
}) =>
  useAiGatewayUsageTimeline(opts.instanceId, {
    ...toUsageQuery(opts.filter, opts.range),
    interval: opts.interval,
    groupBy: opts.groupBy ?? undefined
  });

export let useGatewayTotals = (opts: {
  instanceId: string | null | undefined;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
}) =>
  useAiGatewayUsageBreakdown(opts.instanceId, {
    ...toUsageQuery(opts.filter, opts.range),
    limit: 1,
    compareToPrevious: true
  });

export let GatewayKpiTiles = ({
  instanceId,
  filter,
  range,
  interval,
  hrefFor
}: {
  instanceId: string;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  interval?: GatewayInterval;
  hrefFor?: (kpi: GatewayKpi) => string;
}) => {
  let breakdown = useGatewayTotals({ instanceId, filter, range });
  let timeline = useGatewayTimeline({ instanceId, filter, range, interval });

  let loading = !breakdown.data && !breakdown.error;
  let error = breakdown.error ? 'Could not load usage' : undefined;
  let total = breakdown.data?.total;
  let previous = breakdown.data?.previousTotal ?? null;
  let points = timeline.data;
  let empty = total?.requests === 0;

  let tile = (kpi: GatewayKpi) => ({ loading, error, href: hrefFor?.(kpi) });

  if (!total) {
    return (
      <Grid>
        {['Spend', 'Requests', 'Tokens', 'Error Rate', 'Avg Duration'].map(title => (
          <MetricTile key={title} title={title} loading={loading} error={error} />
        ))}
      </Grid>
    );
  }

  let rate = describeRequestRate(total.requests, range);
  let cacheShare = cacheReadShare(total);

  return (
    <Grid>
      <MetricTile
        {...tile('spend')}
        title="Spend"
        value={formatUsd(total.costUsd)}
        context={
          empty ? (
            'No requests in this range'
          ) : (
            <Context delta={getDelta(total.costUsd, previous?.costUsd)}>
              {total.metorialCostUsd > 0
                ? `${formatUsd(total.metorialCostUsd)} billed by Metorial`
                : null}
            </Context>
          )
        }
        sparkline={sparkline(points, 'Spend', b => b.total.costUsd, formatUsd)}
      />

      <MetricTile
        {...tile('requests')}
        title="Requests"
        value={formatCount(total.requests)}
        context={
          empty ? (
            'No requests in this range'
          ) : (
            <Context delta={getDelta(total.requests, previous?.requests)}>
              {`${formatCount(rate.value, { compact: true })} per ${rate.unit}`}
            </Context>
          )
        }
        sparkline={sparkline(
          points,
          'Requests',
          b => b.total.requests,
          value => formatCount(value)
        )}
      />

      <MetricTile
        {...tile('tokens')}
        title="Tokens"
        value={formatTokens(totalTokens(total))}
        context={
          empty ? undefined : (
            <Context
              delta={getDelta(totalTokens(total), previous ? totalTokens(previous) : null)}
            >
              {cacheShare
                ? `${formatPercent(cacheShare, { precision: 0 })} of input cached`
                : null}
            </Context>
          )
        }
        sparkline={sparkline(points, 'Tokens', b => totalTokens(b.total), formatTokens)}
      />

      <MetricTile
        {...tile('errorRate')}
        title="Error Rate"
        value={formatPercent(errorRate(total))}
        context={
          empty ? undefined : (
            <Context
              delta={getDelta(errorRate(total), previous ? errorRate(previous) : null, {
                mode: 'absolute',
                polarity: 'lower'
              })}
            >
              {`${formatCount(total.failed)} failed · ${formatCount(total.rejected)} rejected`}
            </Context>
          )
        }
        sparkline={sparkline(
          points,
          'Failed or Rejected',
          b => b.total.failed + b.total.rejected,
          value => formatCount(value)
        )}
      />

      <MetricTile
        {...tile('duration')}
        title="Avg Duration"
        value={empty ? '—' : formatDurationMs(total.latencyMs.avg)}
        context={
          empty ? undefined : (
            <Context
              delta={getDelta(total.latencyMs.avg, previous?.latencyMs.avg, {
                polarity: 'lower'
              })}
            >
              {`p95 ${formatDurationMs(total.latencyMs.p95)}`}
            </Context>
          )
        }
        sparkline={sparkline(points, 'Avg Duration', b => b.latencyMs.avg, formatDurationMs)}
      />
    </Grid>
  );
};
