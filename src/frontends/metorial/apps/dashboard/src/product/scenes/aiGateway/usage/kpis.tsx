import { MetricsSummary, type MetricsSummaryItem } from '@metorial/metrics-page';
import { useAiGatewayUsageBreakdown, useAiGatewayUsageTimeline } from '@metorial/state';
import { Text } from '@metorial/ui';
import React from 'react';
import { toUsageQuery } from '../common/filter/params';
import type { GatewayInterval } from '../common/filter/range';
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
  type GatewayDelta,
  type GatewayTimeline
} from './series';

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
  frameless
}: {
  instanceId: string;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  interval?: GatewayInterval;
  frameless?: boolean;
}) => {
  let breakdown = useGatewayTotals({ instanceId, filter, range });

  let total = breakdown.data?.total;
  let previous = breakdown.data?.previousTotal ?? null;
  let loading = !breakdown.data && !breakdown.error;
  let empty = total?.requests === 0;

  if (!total) {
    return (
      <MetricsSummary
        columns={5}
        frameless={frameless}
        loading={loading}
        items={['Spend', 'Requests', 'Tokens', 'Error Rate', 'Avg Duration'].map(label => ({
          id: label,
          label,
          value: breakdown.error ? '—' : '',
          sub: breakdown.error ? 'Could not load usage' : undefined
        }))}
      />
    );
  }

  let rate = describeRequestRate(total.requests, range);
  let cacheShare = cacheReadShare(total);
  let noRequests = 'No requests in this range';

  let items: MetricsSummaryItem[] = [
    {
      id: 'spend',
      label: 'Spend',
      value: formatUsd(total.costUsd),
      sub: empty ? (
        noRequests
      ) : (
        <Context delta={getDelta(total.costUsd, previous?.costUsd)}>
          {total.metorialCostUsd > 0 ? `${formatUsd(total.metorialCostUsd)}` : null}
        </Context>
      )
    },
    {
      id: 'requests',
      label: 'Requests',
      value: formatCount(total.requests),
      sub: empty ? (
        noRequests
      ) : (
        <Context delta={getDelta(total.requests, previous?.requests)}>
          {`${formatCount(rate.value, { compact: true })} per ${rate.unit}`}
        </Context>
      )
    },
    {
      id: 'tokens',
      label: 'Tokens',
      value: formatTokens(totalTokens(total)),
      sub: empty ? undefined : (
        <Context delta={getDelta(totalTokens(total), previous ? totalTokens(previous) : null)}>
          {cacheShare
            ? `${formatPercent(cacheShare, { precision: 0 })} of input cached`
            : null}
        </Context>
      )
    },
    {
      id: 'errorRate',
      label: 'Error Rate',
      value: formatPercent(errorRate(total)),
      sub: empty ? undefined : (
        <Context
          delta={getDelta(errorRate(total), previous ? errorRate(previous) : null, {
            mode: 'absolute',
            polarity: 'lower'
          })}
        >
          {`${formatCount(total.failed)} failed · ${formatCount(total.rejected)} rejected`}
        </Context>
      )
    },
    {
      id: 'duration',
      label: 'Avg Duration',
      value: empty ? '—' : formatDurationMs(total.latencyMs.avg),
      sub: empty ? undefined : (
        <Context
          delta={getDelta(total.latencyMs.avg, previous?.latencyMs.avg, { polarity: 'lower' })}
        >
          {`p95 ${formatDurationMs(total.latencyMs.p95)}`}
        </Context>
      )
    }
  ];

  return <MetricsSummary columns={5} frameless={frameless} items={items} />;
};
