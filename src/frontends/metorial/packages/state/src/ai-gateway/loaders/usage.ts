import {
  DashboardInstanceAiGatewayInferenceLogsGetQuery,
  DashboardInstanceAiGatewayInferenceLogsListQuery,
  DashboardInstanceAiGatewayUsageBreakdownQuery,
  DashboardInstanceAiGatewayUsageTimelineQuery
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';

export let aiGatewayUsageTimelineLoader = createLoader({
  name: 'aiGatewayUsageTimeline',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayUsageTimelineQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.usage.timeline(instanceId, query));
  },
  mutators: {}
});

export let useAiGatewayUsageTimeline = (
  instanceId: string | null | undefined,
  query: DashboardInstanceAiGatewayUsageTimelineQuery | null
) => aiGatewayUsageTimelineLoader.use(instanceId && query ? { instanceId, ...query } : null);

export let aiGatewayUsageBreakdownLoader = createLoader({
  name: 'aiGatewayUsageBreakdown',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayUsageBreakdownQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.usage.breakdown(instanceId, query));
  },
  mutators: {}
});

export let useAiGatewayUsageBreakdown = (
  instanceId: string | null | undefined,
  query: DashboardInstanceAiGatewayUsageBreakdownQuery | null
) => aiGatewayUsageBreakdownLoader.use(instanceId && query ? { instanceId, ...query } : null);

export let aiGatewayInferenceLogsLoader = createLoader({
  name: 'aiGatewayInferenceLogs',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayInferenceLogsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.inferenceLogs.list(instanceId, query));
  },
  mutators: {}
});

export let useDeleteAiGatewayInferenceLog = aiGatewayInferenceLogsLoader.createExternalMutator(
  (i: { instanceId: string; inferenceLogId: string }) =>
    withAuth(sdk => sdk.aiGateway.inferenceLogs.delete(i.instanceId, i.inferenceLogId)),
  { disableToast: true }
);

export let useAiGatewayInferenceLogs = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayInferenceLogsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayInferenceLogsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let aiGatewayInferenceLogLoader = createLoader({
  name: 'aiGatewayInferenceLog',
  parents: [],
  fetch: (
    i: {
      instanceId: string;
      inferenceLogId: string;
    } & DashboardInstanceAiGatewayInferenceLogsGetQuery
  ) => {
    let { instanceId, inferenceLogId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.inferenceLogs.get(instanceId, inferenceLogId, query));
  },
  mutators: {}
});

export let useAiGatewayInferenceLog = (
  instanceId: string | null | undefined,
  inferenceLogId: string | null | undefined,
  query?: DashboardInstanceAiGatewayInferenceLogsGetQuery
) =>
  aiGatewayInferenceLogLoader.use(
    instanceId && inferenceLogId ? { instanceId, inferenceLogId, ...(query ?? {}) } : null
  );
