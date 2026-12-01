import { PageHeader } from '@metorial/layout';
import { Button, Flex } from '@metorial/ui';
import { RiDownload2Line } from '@remixicon/react';
import React from 'react';
import { useGatewayAccess } from '../common/access';
import { GatewayFilterBar } from '../common/filter/filterBar';
import { useGatewayFilterParams } from '../common/filter/params';
import { useGatewayRange, useGatewayRangeParams } from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import type { GatewayUsageFilterField } from '../common/filter/types';
import { GatewayContentLayout } from '../common/layout';
import { showCreateExportDialog } from '../exports/createExportDialog';
import { GatewayUsageBreakdown } from './breakdown';
import { GatewayStack } from './card';
import { GatewayCostSplit } from './costSplit';
import { GatewayKpiTiles } from './kpis';
import { mergeGatewayFilter } from './series';
import { GatewayTrafficChart } from './trafficChart';

let baseFields: GatewayUsageFilterField[] = [
  'tokenId',
  'consumerId',
  'model',
  'virtualModelId',
  'provider',
  'providerConnectionId',
  'status',
  'source'
];

export let usageFilterFields = (features: { caching: boolean; guardrails: boolean }) => [
  ...baseFields,
  ...(features.caching ? (['cacheHit'] as const) : []),
  ...(features.guardrails ? (['guardrailAction'] as const) : [])
];

export let AiGatewayUsage = () => {
  let access = useGatewayAccess();
  let instanceId = access.instanceId;
  let [query, setQuery] = useGatewayRangeParams();
  let [filter, setFilter] = useGatewayFilterParams();
  let range = useGatewayRange(query, { retentionDays: access.config.data?.logRetentionDays });
  let bounds = { from: range.from, to: range.to };

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Usage"
        description="Requests, tokens, spend and latency across the gateway. Filter by token, consumer, model or virtual model."
        actions={
          access.exports ? (
            <Button
              size="2"
              variant="outline"
              iconLeft={<RiDownload2Line />}
              onClick={() => showCreateExportDialog({ filter, range: bounds })}
            >
              Export
            </Button>
          ) : undefined
        }
      />

      <GatewayStack>
        <Flex direction="column" gap={10}>
          <GatewayFilterBar
            value={filter}
            onChange={setFilter}
            fields={usageFilterFields(access)}
          />
          <GatewayRangeToolbar value={query} onChange={setQuery} />
        </Flex>

        {instanceId ? (
          <>
            <GatewayKpiTiles
              instanceId={instanceId}
              filter={filter}
              range={bounds}
              interval={range.interval}
            />

            <GatewayTrafficChart
              instanceId={instanceId}
              filter={filter}
              range={bounds}
              interval={range.interval}
              title="Over Time"
              metrics={['requests', 'tokens', 'spend', 'latency']}
              splittable
              linkToRequests={access.canReadLogs}
            />

            <GatewayUsageBreakdown
              instanceId={instanceId}
              filter={filter}
              range={bounds}
              onFilter={extra => setFilter(current => mergeGatewayFilter(current, extra))}
            />

            <GatewayCostSplit
              instanceId={instanceId}
              filter={filter}
              range={bounds}
              caching={access.caching}
              guardrails={access.guardrails}
              canReadLogs={access.canReadLogs}
            />
          </>
        ) : null}
      </GatewayStack>
    </GatewayContentLayout>
  );
};
