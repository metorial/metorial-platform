import {
  aiGatewayAlertRecipientsLoader,
  aiGatewayLimitAlertsLoader,
  aiGatewayLimitAlertTriggersLoader,
  aiGatewayLimitsLoader,
  useAiGatewayUsageTimeline
} from '@metorial/state';
import { useMemo } from 'react';

let recentTriggerCount = 5;

let suggestionWindowDays = 30;

let hourMs = 60 * 60 * 1000;

export let useInstanceLimits = (instanceId: string) =>
  aiGatewayLimitsLoader.use({
    instanceId,
    scope: 'instance',
    limit: 100,
    order: 'asc'
  });

export let useKeyLimits = (instanceId: string) => {
  let limits = aiGatewayLimitsLoader.use({ instanceId, limit: 100, order: 'asc' });

  return useMemo(
    () =>
      limits.data
        ? {
            ...limits,
            data: {
              ...limits.data,
              items: limits.data.items.filter(
                limit => limit.scope == 'token' || limit.scope == 'consumer'
              )
            }
          }
        : limits,
    [limits]
  );
};

export let useTokenLimits = (instanceId: string, tokenId: string) =>
  aiGatewayLimitsLoader.use({
    instanceId,
    tokenId,
    limit: 100,
    order: 'asc'
  });

export let useLimitAlerts = (instanceId: string) =>
  aiGatewayLimitAlertsLoader.use({
    instanceId,
    limit: 100,
    order: 'asc'
  });

export let useInstanceRecipients = (instanceId: string) =>
  aiGatewayAlertRecipientsLoader.use({
    instanceId,
    allAlerts: true,
    limit: 100,
    order: 'asc'
  });

export let useRecentTriggers = (instanceId: string) =>
  aiGatewayLimitAlertTriggersLoader.use({
    instanceId,
    limit: recentTriggerCount,
    order: 'desc'
  });

export let useRecentSpend = (instanceId: string) => {
  let query = useMemo(() => {
    let to = new Date(Math.ceil(Date.now() / hourMs) * hourMs);
    let from = new Date(to.getTime() - suggestionWindowDays * 24 * hourMs);
    return { from, to, interval: '1d' as const };
  }, []);

  let timeline = useAiGatewayUsageTimeline(instanceId, query);

  return {
    isLoading: timeline.isLoading,
    spend: timeline.data
      ? timeline.data.buckets.reduce((sum, bucket) => sum + bucket.total.costUsd, 0)
      : null
  };
};
