import {
  applyMetricsQuery,
  autoMetricsInterval,
  defaultMetricsIntervals,
  defaultMetricsRangePresets,
  type MetricsQuery,
  parseMetricsQuery,
  resolveMetricsInterval,
  useMetricsTimeRange
} from '@metorial/metrics-page';
import type { DashboardInstanceAiGatewayUsageTimelineQuery } from '@metorial/dashboard-sdk';
import { useAiGatewayConfig, useCurrentInstance } from '@metorial/state';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

let DAY = 24 * 60 * 60 * 1000;

export type GatewayInterval = NonNullable<
  DashboardInstanceAiGatewayUsageTimelineQuery['interval']
>;

export type GatewayRangePreset = '24h' | '7d' | '30d';

export type GatewayRange = {
  from: Date;
  to: Date;
  interval: GatewayInterval | undefined;
};

let gatewayIntervalIds: GatewayInterval[] = ['5m', '15m', '1h', '6h', '1d'];

export let gatewayRangePresets = defaultMetricsRangePresets.filter(preset =>
  ['24h', '7d', '30d'].includes(preset.id)
);

export let gatewayIntervals = defaultMetricsIntervals.filter(interval =>
  gatewayIntervalIds.includes(interval.id as GatewayInterval)
);

export let gatewayDefaultPreset: GatewayRangePreset = '7d';

export let gatewayMaxPoints = 1500;

export let gatewayMaxSpanMs = 400 * DAY;

export let gatewayRetentionMs = (retentionDays: number | null | undefined) =>
  retentionDays ? retentionDays * DAY : undefined;

export let useGatewayRetentionMs = (retentionDays?: number | null) => {
  let instance = useCurrentInstance();
  let config = useAiGatewayConfig(retentionDays === undefined ? instance.data?.id : null);

  return gatewayRetentionMs(retentionDays ?? config.data?.logRetentionDays);
};

export let useGatewayRangeParams = (opts: { defaultPreset?: GatewayRangePreset } = {}) => {
  let [params, setParams] = useSearchParams();

  let query = parseMetricsQuery(params, {
    presets: gatewayRangePresets,
    intervals: gatewayIntervals,
    defaultQuery: {
      range: { type: 'preset', preset: opts.defaultPreset ?? gatewayDefaultPreset },
      interval: autoMetricsInterval
    }
  });

  let setQuery = useCallback(
    (next: MetricsQuery) =>
      setParams(current => {
        let updated = applyMetricsQuery(current, next);
        updated.delete('before');
        updated.delete('after');
        return updated;
      }),
    [setParams]
  );

  return [query, setQuery] as const;
};

export let useGatewayRange = (
  query: MetricsQuery,
  opts: { retentionDays?: number | null; refreshIntervalMs?: number } = {}
) => {
  let retentionMs = useGatewayRetentionMs(opts.retentionDays);

  let range = useMetricsTimeRange(query.range, {
    presets: gatewayRangePresets,
    retentionMs,
    maxSpanMs: gatewayMaxSpanMs,
    refreshIntervalMs: opts.refreshIntervalMs
  });

  return useMemo<GatewayRange>(() => {
    let interval = resolveMetricsInterval(query.interval, gatewayIntervals, range, {
      maxPoints: gatewayMaxPoints
    });

    return {
      from: range.from,
      to: range.to,
      interval: interval?.id as GatewayInterval | undefined
    };
  }, [range, query.interval]);
};
