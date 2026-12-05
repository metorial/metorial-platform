import type { DashboardInstanceAiGatewayUsageBreakdownOutput } from '@metorial/dashboard-sdk';
import {
  aiGatewayProviderConnectionsLoader,
  useAiGatewayUsageBreakdown
} from '@metorial/state';
import { useMemo } from 'react';
import { useRecentRange } from '../catalog/range';

export type UsageRow = DashboardInstanceAiGatewayUsageBreakdownOutput['rows'][number];

export let connectionLookupLimit = 100;

// Bypasses usePaginator, which reads `before`/`after` from the URL and would page this lookup
// together with whatever list the current page shows.
export let useAllProviderConnections = (instanceId: string | null | undefined) =>
  aiGatewayProviderConnectionsLoader.use(
    instanceId ? { instanceId, limit: connectionLookupLimit } : null
  );

export let useRecentUsageBy = (
  instanceId: string | null | undefined,
  groupBy: 'provider_connection' | 'model',
  filter: { providerConnectionId?: string } = {}
) => {
  let range = useRecentRange();
  let breakdown = useAiGatewayUsageBreakdown(instanceId, {
    ...range,
    ...filter,
    groupBy,
    limit: 100
  });

  let rows = useMemo(
    () =>
      new Map(
        (breakdown.data?.rows ?? []).flatMap(row => (row.key ? [[row.key, row] as const] : []))
      ),
    [breakdown.data]
  );

  return { breakdown, rows, range };
};
