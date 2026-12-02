import { type ChartColor, formatNumber } from '@metorial/chart';
import {
  autoMetricsInterval,
  MetricTile,
  MetricTileGrid,
  type MetricsQuery
} from '@metorial/metrics-page';
import { useAiGatewayUsageBreakdown, useAiGatewayUsageTimeline } from '@metorial/state';
import { formatCount } from '../common/format';
import { useGatewayRange } from '../common/filter/range';
import type { GatewayGuardrailAction } from '../common/filter/types';
import { useGatewayLinks } from '../common/links';

let lastWeek: MetricsQuery = {
  range: { type: 'preset', preset: '7d' },
  interval: autoMetricsInterval
};

let actionStats: {
  action: GatewayGuardrailAction;
  title: string;
  context: string;
  color: ChartColor;
}[] = [
  {
    action: 'block',
    title: 'Blocked',
    context: 'Last 7 days · rejected before the model',
    color: 'red'
  },
  {
    action: 'redact',
    title: 'Redacted',
    context: 'Last 7 days · sent with placeholders',
    color: 'blue'
  },
  {
    action: 'flag',
    title: 'Flagged',
    context: 'Last 7 days · sent unchanged',
    color: 'orange'
  }
];

let ActionTile = ({
  instanceId,
  stat,
  range
}: {
  instanceId: string;
  stat: (typeof actionStats)[number];
  range: ReturnType<typeof useGatewayRange>;
}) => {
  let links = useGatewayLinks();
  let breakdown = useAiGatewayUsageBreakdown(instanceId, {
    from: range.from,
    to: range.to,
    guardrailAction: stat.action
  });
  let timeline = useAiGatewayUsageTimeline(instanceId, {
    from: range.from,
    to: range.to,
    interval: range.interval,
    guardrailAction: stat.action
  });

  return (
    <MetricTile
      title={stat.title}
      value={breakdown.data ? formatCount(breakdown.data.total.requests) : undefined}
      context={stat.context}
      href={links.requestsFor({ guardrailAction: stat.action }, lastWeek)}
      loading={breakdown.isLoading || timeline.isLoading}
      error={breakdown.error || timeline.error ? 'Could not load activity' : undefined}
      sparkline={{
        series: [
          {
            id: stat.action,
            name: stat.title,
            color: stat.color,
            entries: (timeline.data?.buckets ?? []).map(bucket => ({
              key: bucket.start,
              value: bucket.total.requests
            }))
          }
        ],
        valueFormatter: n => formatNumber(n),
        yMin: 0,
        xAxis: 'time',
        domain: { from: range.from, to: range.to },
        tooltip: true
      }}
    />
  );
};

export let RecentGuardrailMatches = ({ instanceId }: { instanceId: string }) => {
  let range = useGatewayRange(lastWeek);

  return (
    <MetricTileGrid>
      {actionStats.map(stat => (
        <ActionTile key={stat.action} instanceId={instanceId} stat={stat} range={range} />
      ))}
    </MetricTileGrid>
  );
};
