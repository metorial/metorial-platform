import { Chart, formatCurrency, formatNumber, type TimelineBarClick } from '@metorial/chart';
import { Flex, OptionToggle, Select, Text } from '@metorial/ui';
import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { GatewayInterval } from '../common/filter/range';
import type { GatewayUsageFilter } from '../common/filter/types';
import { formatCount, formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { GatewayCard } from './card';
import { useGatewayTimeline } from './kpis';
import { useSearchParamOption } from './params';
import {
  filterForGroupKey,
  gatewayIntervalMs,
  latencySeries,
  mergeGatewayFilter,
  splitSeries,
  trafficSeries,
  type GatewayTimelineGroup,
  type GatewayTrafficMetric
} from './series';

export type GatewayChartMetric = GatewayTrafficMetric | 'latency';

let metricLabels: Record<GatewayChartMetric, string> = {
  requests: 'Requests',
  spend: 'Spend',
  tokens: 'Tokens',
  latency: 'Latency'
};

export let gatewaySplitOptions: { id: GatewayTimelineGroup; label: string }[] = [
  { id: 'model', label: 'Model' },
  { id: 'provider', label: 'Provider' },
  { id: 'provider_connection', label: 'Connection' },
  { id: 'token', label: 'Token' },
  { id: 'consumer', label: 'Consumer' },
  { id: 'virtual_model', label: 'Virtual Model' },
  { id: 'source', label: 'Source' }
];

let noSplit = 'none';

let splitIds = [noSplit, ...gatewaySplitOptions.map(option => option.id)] as const;

let valueFormatters: Record<GatewayChartMetric, (value: number) => string> = {
  requests: value => formatCount(value),
  spend: formatUsd,
  tokens: formatTokens,
  latency: formatDurationMs
};

let tickFormatters: Record<GatewayChartMetric, (value: number) => string> = {
  requests: value => (Number.isInteger(value) ? formatNumber(value, { compact: true }) : ''),
  spend: value => formatCurrency(value, { compact: true }),
  tokens: formatTokens,
  latency: formatDurationMs
};

export let GatewayTrafficChart = ({
  instanceId,
  filter,
  range,
  interval,
  title,
  description,
  metrics,
  splittable,
  linkToRequests
}: {
  instanceId: string;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  interval?: GatewayInterval;
  title: string;
  description?: React.ReactNode;
  metrics: readonly GatewayChartMetric[];
  splittable?: boolean;
  linkToRequests?: boolean;
}) => {
  let navigate = useNavigate();
  let links = useGatewayLinks();
  let [metric, setMetric] = useSearchParamOption('metric', metrics, metrics[0]);
  let [splitParam, setSplit] = useSearchParamOption('split', splitIds, noSplit);
  let split =
    splittable && metric != 'latency' && splitParam != noSplit
      ? (splitParam as GatewayTimelineGroup)
      : null;

  let timeline = useGatewayTimeline({ instanceId, filter, range, interval, groupBy: split });
  let data = timeline.data;

  let series = useMemo(() => {
    if (!data) return [];
    if (metric == 'latency') return latencySeries(data);
    return split ? splitSeries(data, metric) : trafficSeries(data, metric);
  }, [data, metric, split]);

  let onBarClick =
    linkToRequests && metric != 'latency'
      ? ({ seriesIndex, from, to }: TimelineBarClick) => {
          let seriesId = seriesIndex === null ? null : (series[seriesIndex]?.id ?? null);
          let extra =
            seriesId === null
              ? null
              : split
                ? filterForGroupKey(split, seriesId)
                : metric == 'requests'
                  ? filterForGroupKey('status', seriesId)
                  : null;

          navigate(links.requestsFor(mergeGatewayFilter(filter, extra), { from, to }));
        }
      : undefined;

  return (
    <GatewayCard
      title={title}
      description={description}
      actions={
        <>
          {splittable && metric != 'latency' ? (
            <Flex align="center" gap={8}>
              <Text as="span" size="1" weight="medium" color="gray600">
                Split by
              </Text>
              <div style={{ width: 150 }}>
                <Select
                  size="1"
                  label="Split by"
                  hideLabel
                  value={splitParam}
                  onChange={value => setSplit(value as (typeof splitIds)[number])}
                  items={[{ id: noSplit, label: 'None' }, ...gatewaySplitOptions]}
                />
              </div>
            </Flex>
          ) : null}

          {metrics.length > 1 ? (
            <OptionToggle
              size="1"
              itemMinWidth={0}
              ariaLabel="Metric"
              items={metrics.map(id => ({ id, label: metricLabels[id] }))}
              value={metric}
              onChange={value => setMetric(value as GatewayChartMetric)}
            />
          ) : null}
        </>
      }
    >
      <Chart
        type={metric == 'latency' ? 'line' : 'bar'}
        stacked={metric != 'latency'}
        height={240}
        xAxis="time"
        domain={range}
        yMin={0}
        intervalMs={data ? gatewayIntervalMs[data.interval] : undefined}
        series={series}
        valueFormatter={valueFormatters[metric]}
        tickFormatter={tickFormatters[metric]}
        tooltipTotalLabel={
          metric == 'latency' ? undefined : metricLabels[metric].toLowerCase()
        }
        clickHint={onBarClick ? 'Click to view requests' : undefined}
        onBarClick={onBarClick}
        loading={!data && !timeline.error}
        error={timeline.error ? 'Could not load usage.' : undefined}
        emptyText="No requests in this range."
      />
    </GatewayCard>
  );
};
