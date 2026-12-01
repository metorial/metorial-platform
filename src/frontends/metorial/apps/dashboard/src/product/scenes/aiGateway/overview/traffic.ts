import { useAiGatewayUsageBreakdown } from '@metorial/state';
import { useMemo, useRef } from 'react';
import { useInterval } from 'react-use';

let DAY = 24 * 60 * 60 * 1000;

let firstRequestPollMs = 10 * 1000;

let fallbackRetentionDays = 30;

export type GatewayTrafficState = 'loading' | 'empty' | 'active';

export let useGatewayTraffic = (
  instanceId: string | null | undefined,
  config: { data?: { logRetentionDays: number } | null; error?: unknown }
) => {
  let retentionDays =
    config.data?.logRetentionDays ?? (config.error ? fallbackRetentionDays : undefined);

  let range = useMemo(() => {
    if (!retentionDays) return null;

    let now = Date.now();
    return { from: new Date(now - retentionDays * DAY), to: new Date(now + DAY) };
  }, [retentionDays]);

  let probe = useAiGatewayUsageBreakdown(instanceId, range ? { ...range, limit: 1 } : null);
  let seenTraffic = useRef(false);
  if (probe.data && probe.data.total.requests > 0) seenTraffic.current = true;

  let state: GatewayTrafficState = seenTraffic.current
    ? 'active'
    : probe.data
      ? 'empty'
      : probe.error
        ? 'active'
        : 'loading';

  useInterval(() => probe.refetch(), state == 'empty' ? firstRequestPollMs : null);

  return state;
};
