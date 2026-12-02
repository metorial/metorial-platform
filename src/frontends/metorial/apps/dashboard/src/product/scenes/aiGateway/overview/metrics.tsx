import type { DashboardInstanceAiGatewayConfigGetOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import type { MetricsQuery } from '@metorial/metrics-page';
import {
  aiGatewayInferenceLogsLoader,
  aiGatewayProviderConnectionsLoader,
  aiGatewayVirtualModelsLoader,
  useAiGatewayUsageBreakdown,
  useAiGatewayVirtualModelInsights
} from '@metorial/state';
import { Button, Flex, Text } from '@metorial/ui';
import { SideBox } from '@metorial/ui-product';
import { RiCodeSSlashLine, RiKey2Line } from '@remixicon/react';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { AttentionCallouts } from '../common/attentionCallouts';
import { showGatewayQuickstart } from '../common/codeTabs';
import { EndpointCopy } from '../common/endpointCopy';
import { gatewayRecentLimit } from '../common/entityOptions';
import { toUsageQuery } from '../common/filter/params';
import { useGatewayRange } from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import { formatCount, formatUsd } from '../common/format';
import { useGatewayLinks, useOpenRequest, withGatewayQuery } from '../common/links';
import { MetorialLogoTile, ProviderLogo, VirtualModelIcon } from '../common/logos';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';
import { GatewayRequestTable, useConnectionNames } from '../requests/table';
import {
  GatewayBarList,
  GatewayCard,
  GatewayCardEmpty,
  GatewayGrid,
  GatewayStack,
  type GatewayBarListRow
} from '../usage/card';
import { GatewayKpiTiles } from '../usage/kpis';
import { describeGroupKey, gatewayNoneKey, gatewayPlaygroundTokenKey } from '../usage/series';
import { GatewayTrafficChart } from '../usage/trafficChart';

type Config = DashboardInstanceAiGatewayConfigGetOutput;

type Range = { from: Date; to: Date };

let failedStatuses = ['failed', 'rejected'] as const;

let insightsDays = 7;

let ratioOf = (value: number, max: number) => (max > 0 ? value / max : 0);

let TopModels = ({
  instanceId,
  range,
  query
}: {
  instanceId: string;
  range: Range;
  query: MetricsQuery;
}) => {
  let links = useGatewayLinks();
  let breakdown = useAiGatewayUsageBreakdown(instanceId, {
    ...toUsageQuery({}, range),
    groupBy: 'model',
    orderBy: 'cost',
    limit: 6
  });

  let rows = breakdown.data?.rows.filter(row => row.key) ?? [];
  let max = Math.max(0, ...rows.map(row => row.costUsd));

  return (
    <GatewayCard
      title="Top Models"
      description="By spend"
      actions={
        <Link to={withGatewayQuery(links.usageFor(null, query), { group: 'model' })}>
          <Button as="span" size="1" variant="outline">
            View Usage
          </Button>
        </Link>
      }
    >
      <GatewayBarList
        loading={!breakdown.data && !breakdown.error}
        error={breakdown.error ? 'Could not load models.' : undefined}
        rows={rows.map<GatewayBarListRow>(row => ({
          id: row.key!,
          label: <ModelChip slug={row.key!} name={row.label} link={false} />,
          value: formatUsd(row.costUsd),
          detail: `${formatCount(row.requests)} req`,
          ratio: ratioOf(row.costUsd, max),
          href: links.modelHref(row.key)
        }))}
      />
    </GatewayCard>
  );
};

let TopTokens = ({ instanceId, range }: { instanceId: string; range: Range }) => {
  let links = useGatewayLinks();
  let breakdown = useAiGatewayUsageBreakdown(instanceId, {
    ...toUsageQuery({}, range),
    groupBy: 'token',
    orderBy: 'requests',
    limit: 5
  });

  let rows = breakdown.data?.rows.filter(row => row.key) ?? [];
  let max = Math.max(0, ...rows.map(row => row.requests));

  return (
    <GatewayCard title="Top Tokens" description="By requests">
      <GatewayBarList
        loading={!breakdown.data && !breakdown.error}
        error={breakdown.error ? 'Could not load tokens.' : undefined}
        rows={rows.map<GatewayBarListRow>(row => {
          let playground = row.key == gatewayPlaygroundTokenKey;

          return {
            id: row.key!,
            label: (
              <Flex align="center" gap={8}>
                <RiKey2Line size={16} />
                <Text as="span" size="2" truncate>
                  {playground ? 'Playground' : describeGroupKey('token', row.key, row.label)}
                </Text>
              </Flex>
            ),
            value: formatCount(row.requests),
            detail: formatUsd(row.costUsd),
            ratio: ratioOf(row.requests, max),
            href: playground
              ? links.usageFor({ source: ['playground'] }, range)
              : links.tokenHref(row.key!)
          };
        })}
      />
    </GatewayCard>
  );
};

let ProviderHealth = ({ instanceId, config }: { instanceId: string; config: Config }) => {
  let links = useGatewayLinks();
  let connections = aiGatewayProviderConnectionsLoader.use({
    instanceId,
    limit: gatewayRecentLimit
  });

  let ctx = useInstanceContext();
  let active = (connections.data?.items ?? []).filter(
    item => !item.deletedAt && item.status != 'disabled'
  );

  return (
    <GatewayCard
      title="Provider Health"
      actions={
        <Link
          to={Paths.instance.aiGateway.connections(
            ctx.organization,
            ctx.project,
            ctx.instance
          )}
        >
          <Button as="span" size="1" variant="outline">
            Connections
          </Button>
        </Link>
      }
    >
      <GatewayBarList
        loading={!connections.data && !connections.error}
        error={connections.error ? 'Could not load connections.' : undefined}
        rows={[
          ...active.map<GatewayBarListRow>(connection => ({
            id: connection.id,
            label: (
              <Flex align="center" gap={8}>
                <ProviderLogo
                  provider={{ slug: connection.provider.slug, name: connection.provider.name }}
                />
                <Text as="span" size="2" truncate>
                  {connection.name}
                </Text>
              </Flex>
            ),
            value: <GatewayStatusBadge status={connection.status} size="1" />,
            ratio: 0,
            href: links.connectionHref(connection.id)
          })),
          {
            id: 'metorial',
            label: (
              <Flex align="center" gap={8}>
                <MetorialLogoTile />
                <Text as="span" size="2">
                  Metorial Models
                </Text>
              </Flex>
            ),
            value: (
              <GatewayStatusBadge
                status={config.settings.metorialModels.enabled ? 'enabled' : 'disabled'}
                label={config.settings.metorialModels.enabled ? 'Enabled' : 'Off'}
                size="1"
              />
            ),
            ratio: 0
          }
        ]}
      />
    </GatewayCard>
  );
};

let VirtualModelSavings = ({
  instanceId,
  virtualModelId
}: {
  instanceId: string;
  virtualModelId: string;
}) => {
  let insights = useAiGatewayVirtualModelInsights(instanceId, virtualModelId, {
    days: insightsDays
  });
  let saved = insights.data?.savings?.savedUsd;

  return saved && saved > 0 ? <>saved {formatUsd(saved)}</> : null;
};

let BusiestVirtualModels = ({ instanceId, range }: { instanceId: string; range: Range }) => {
  let ctx = useInstanceContext();
  let links = useGatewayLinks();
  let breakdown = useAiGatewayUsageBreakdown(instanceId, {
    ...toUsageQuery({}, range),
    groupBy: 'virtual_model',
    orderBy: 'requests',
    limit: 6
  });
  let virtualModels = aiGatewayVirtualModelsLoader.use({
    instanceId,
    limit: gatewayRecentLimit
  });
  let versions = useMemo(
    () =>
      new Map(
        (virtualModels.data?.items ?? []).map(item => [item.id, item.currentVersion?.number])
      ),
    [virtualModels.data]
  );

  let rows = (breakdown.data?.rows ?? [])
    .filter(row => row.key && row.key != gatewayNoneKey)
    .slice(0, 5);
  let max = Math.max(0, ...rows.map(row => row.requests));

  return (
    <GatewayCard
      title="Virtual Models"
      description="Busiest in this range"
      actions={
        <Link
          to={Paths.instance.aiGateway.virtualModels(
            ctx.organization,
            ctx.project,
            ctx.instance
          )}
        >
          <Button as="span" size="1" variant="outline">
            All Virtual Models
          </Button>
        </Link>
      }
    >
      <GatewayBarList
        loading={!breakdown.data && !breakdown.error}
        error={breakdown.error ? 'Could not load virtual models.' : undefined}
        emptyText="No requests went through a virtual model in this range."
        rows={rows.map<GatewayBarListRow>(row => {
          let version = versions.get(row.key!);

          return {
            id: row.key!,
            label: (
              <Flex align="center" gap={8}>
                <VirtualModelIcon />
                <Text as="span" size="2" truncate>
                  {row.label ?? row.key}
                </Text>
                {version ? (
                  <Text as="span" size="1" color="gray600">
                    v{version}
                  </Text>
                ) : null}
              </Flex>
            ),
            value: `${formatCount(row.requests)} req`,
            detail: <VirtualModelSavings instanceId={instanceId} virtualModelId={row.key!} />,
            ratio: ratioOf(row.requests, max),
            href: links.virtualModelHref(row.key)
          };
        })}
      />
    </GatewayCard>
  );
};

let RecentFailures = ({ instanceId, query }: { instanceId: string; query: MetricsQuery }) => {
  let links = useGatewayLinks();
  let openRequest = useOpenRequest();
  let connectionNames = useConnectionNames(instanceId);
  let logs = aiGatewayInferenceLogsLoader.use({
    instanceId,
    status: [...failedStatuses],
    limit: 5
  });

  return (
    <GatewayCard
      title="Recent Failures"
      description="Failed and rejected requests, newest first"
      actions={
        <Link to={links.requestsFor({ status: [...failedStatuses] }, query)}>
          <Button as="span" size="1" variant="outline">
            View All
          </Button>
        </Link>
      }
    >
      {renderWithLoader({ logs })(({ logs }) =>
        logs.data.items.length ? (
          <GatewayRequestTable
            variant="compact"
            logs={logs.data.items}
            connectionNames={connectionNames}
            onOpen={openRequest}
          />
        ) : (
          <GatewayCardEmpty>No failed or rejected requests.</GatewayCardEmpty>
        )
      )}
    </GatewayCard>
  );
};

export let OverviewMetrics = ({
  instanceId,
  config,
  query,
  onQueryChange,
  canReadLogs
}: {
  instanceId: string;
  config: Config;
  query: MetricsQuery;
  onQueryChange: (query: MetricsQuery) => void;
  canReadLogs: boolean;
}) => {
  let links = useGatewayLinks();
  let range = useGatewayRange(query, { retentionDays: config.logRetentionDays });
  let bounds = { from: range.from, to: range.to };
  let connections = aiGatewayProviderConnectionsLoader.use({
    instanceId,
    limit: gatewayRecentLimit
  });

  return (
    <GatewayStack>
      <SideBox
        title="Gateway Endpoint"
        description="Point any OpenAI- or Anthropic-compatible SDK here."
      >
        <Flex align="center" gap={10} wrap="wrap">
          <EndpointCopy inferenceUrl={config.inferenceUrl} />
          {config.inferenceUrl ? (
            <Button
              size="2"
              variant="outline"
              iconLeft={<RiCodeSSlashLine />}
              onClick={() => showGatewayQuickstart({ inferenceUrl: config.inferenceUrl })}
            >
              View Code
            </Button>
          ) : null}
        </Flex>
      </SideBox>

      <AttentionCallouts config={config} connections={connections.data?.items} />

      <GatewayCard
        title="Usage"
        actions={
          <>
            <GatewayRangeToolbar
              value={query}
              onChange={onQueryChange}
              retentionDays={config.logRetentionDays}
              hideInterval
              size="1"
              justify="end"
            />

            <Link to={links.usageFor(null, query)}>
              <Button as="span" size="1" variant="outline">
                View More
              </Button>
            </Link>
          </>
        }
        flush
      >
        <GatewayKpiTiles
          instanceId={instanceId}
          filter={{}}
          range={bounds}
          interval={range.interval}
          frameless
        />
      </GatewayCard>

      <GatewayTrafficChart
        instanceId={instanceId}
        filter={{}}
        range={bounds}
        interval={range.interval}
        title="Traffic"
        metrics={['requests', 'spend', 'tokens']}
        linkToRequests={canReadLogs}
      />

      <GatewayGrid>
        <TopModels instanceId={instanceId} range={bounds} query={query} />
        <TopTokens instanceId={instanceId} range={bounds} />
      </GatewayGrid>

      <GatewayGrid>
        <ProviderHealth instanceId={instanceId} config={config} />
        <BusiestVirtualModels instanceId={instanceId} range={bounds} />
      </GatewayGrid>

      {canReadLogs ? <RecentFailures instanceId={instanceId} query={query} /> : null}
    </GatewayStack>
  );
};
