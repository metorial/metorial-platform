import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import type { DashboardInstanceAiGatewayInferenceLogsListQuery } from '@metorial/dashboard-sdk';
import { Paths } from '@metorial/frontend-config';
import { PageHeader } from '@metorial/layout';
import { EventsChartCard, type EventsChartBucket } from '@metorial/metrics-page';
import { useAiGatewayInferenceLogs } from '@metorial/state';
import { Button, Callout, Flex, Text } from '@metorial/ui';
import { useDebounced } from '@metorial/use-debounced';
import {
  RiCodeSSlashLine,
  RiDownload2Line,
  RiFileList3Line,
  RiKey2Line,
  RiPulseLine
} from '@remixicon/react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInterval } from 'react-use';
import { useInstanceContext } from '../../../lib/dataList';
import { aiGatewayLogReadScope, useGatewayAccess, type GatewayAccess } from '../common/access';
import { showGatewayQuickstart } from '../common/codeTabs';
import { GatewayEmptyState } from '../common/emptyState';
import { GatewayFilterBar } from '../common/filter/filterBar';
import {
  hasGatewayFilter,
  toFilterQuery,
  useGatewayFilterParams
} from '../common/filter/params';
import {
  useGatewayRange,
  useGatewayRangeParams,
  type GatewayInterval,
  type GatewayRangePreset
} from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import type { GatewayUsageFilter, GatewayUsageFilterField } from '../common/filter/types';
import { GatewayContentLayout } from '../common/layout';
import { createTokenHref, useRequestPanelParam } from '../common/links';
import { showCreateExportDialog } from '../exports/createExportDialog';
import { useGatewayTraffic } from '../overview/traffic';
import { GatewayCardEmpty, GatewayStack } from '../usage/card';
import { useGatewayTimeline } from '../usage/kpis';
import { gatewayIntervalMs } from '../usage/series';
import { RequestPanel } from './requestPanel';
import { GatewayRequestTable, useConnectionNames } from './table';

let livePollMs = 5 * 1000;

let pageSize = 25;

let searchParam = 'requestId';

let defaultPreset: GatewayRangePreset = '24h';

let baseFields: GatewayUsageFilterField[] = [
  'status',
  'model',
  'virtualModelId',
  'tokenId',
  'consumerId',
  'provider',
  'source'
];

let requestFilterFields = (features: { caching: boolean; guardrails: boolean }) => [
  ...baseFields,
  ...(features.caching ? (['cacheHit'] as const) : []),
  ...(features.guardrails ? (['guardrailCheck', 'guardrailAction'] as const) : [])
];

export let RequestsNoAccess = ({ title = 'Requests' }: { title?: string }) => (
  <GatewayContentLayout>
    <PageHeader title={title} />
    <Callout color="gray">
      Viewing requests needs the <code>{aiGatewayLogReadScope}</code> permission. Ask an
      organization admin for access.
    </Callout>
  </GatewayContentLayout>
);

let ContentLoggingCallout = ({ access }: { access: GatewayAccess }) => {
  let ctx = useInstanceContext();
  let config = access.config.data;
  if (!config) return null;

  let settingsHref = Paths.instance.aiGateway.settings(
    ctx.organization,
    ctx.project,
    ctx.instance
  );
  let contentLogging = config.settings.contentLogging;

  return contentLogging.enabled ? (
    <Callout
      color="blue"
      action={
        <Link to={settingsHref}>
          <Button as="span" size="1" variant="outline">
            Change in Settings
          </Button>
        </Link>
      }
    >
      Prompts and responses are stored for {contentLogging.retentionDays} days, metadata for{' '}
      {config.logRetentionDays} days.
    </Callout>
  ) : (
    <Callout
      color="gray"
      action={
        access.canWrite ? (
          <Link to={settingsHref}>
            <Button as="span" size="1" variant="outline">
              Turn It On
            </Button>
          </Link>
        ) : undefined
      }
    >
      Content logging is off, so only metadata is stored. Turn it on to inspect prompts and
      replay requests against virtual models.
    </Callout>
  );
};

let useRequestSearch = () => {
  let [params, setParams] = useSearchParams();
  let [search, setSearch] = useState(() => params.get(searchParam) ?? '');
  let debounced = useDebounced(search.trim(), 300);

  useEffect(() => {
    setParams(
      current => {
        if ((current.get(searchParam) ?? '') == debounced) return current;

        let next = new URLSearchParams(current);
        if (debounced) next.set(searchParam, debounced);
        else next.delete(searchParam);
        next.delete('before');
        next.delete('after');
        return next;
      },
      { replace: true }
    );
  }, [debounced, setParams]);

  return { state: [search, setSearch] as const, value: params.get(searchParam) ?? '' };
};

let TrafficStrip = ({
  instanceId,
  filter,
  range,
  interval,
  selection,
  onRangeChange,
  onClear
}: {
  instanceId: string;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  interval: GatewayInterval | undefined;
  selection: { from: Date; to: Date } | null;
  onRangeChange: (range: { from: Date; to: Date }) => void;
  onClear: () => void;
}) => {
  let timeline = useGatewayTimeline({ instanceId, filter, range, interval });
  let data = timeline.data;

  let series = useMemo(
    () =>
      data
        ? [
            {
              id: 'succeeded',
              name: 'Succeeded',
              color: 'blue' as const,
              entries: data.buckets.map(bucket => ({
                key: bucket.start,
                value: bucket.total.succeeded + bucket.total.cancelled
              }))
            },
            {
              id: 'failed',
              name: 'Failed or Rejected',
              color: 'red' as const,
              entries: data.buckets.map(bucket => ({
                key: bucket.start,
                value: bucket.total.failed + bucket.total.rejected
              }))
            }
          ]
        : [],
    [data]
  );

  return (
    <EventsChartCard
      variant="strip"
      title="Requests"
      height={90}
      series={series}
      domain={range}
      intervalMs={data ? gatewayIntervalMs[data.interval] : undefined}
      loading={!data && !timeline.error}
      error={timeline.error ? 'Could not load the timeline.' : undefined}
      emptyText="No requests in this range."
      totalLabel="requests"
      hint="Drag to zoom"
      clickHint="Click to show this bucket"
      selection={{
        range: selection,
        onChange: next => onRangeChange({ from: new Date(next.from), to: new Date(next.to) }),
        onClear
      }}
      onBucketClick={(bucket: EventsChartBucket) => onRangeChange(bucket)}
    />
  );
};

let RequestsList = ({
  instanceId,
  query,
  live,
  panelOpen,
  filtered,
  onOpen
}: {
  instanceId: string;
  query: DashboardInstanceAiGatewayInferenceLogsListQuery;
  live: boolean;
  panelOpen: boolean;
  filtered: boolean;
  onOpen: (id: string) => void;
}) => {
  let [params] = useSearchParams();
  let connectionNames = useConnectionNames(instanceId);
  let logs = useAiGatewayInferenceLogs(instanceId, query);
  let onFirstPage = !params.get('before') && !params.get('after');

  useInterval(() => logs.refetch(), live && onFirstPage && !panelOpen ? livePollMs : null);

  return renderWithPagination(logs, {
    emptyState: (
      <GatewayCardEmpty>
        {filtered
          ? 'No requests match these filters in this range.'
          : 'No requests in this range.'}
      </GatewayCardEmpty>
    )
  })(({ data }) => (
    <GatewayRequestTable logs={data.items} connectionNames={connectionNames} onOpen={onOpen} />
  ));
};

let RequestsContent = ({ access }: { access: GatewayAccess }) => {
  let ctx = useInstanceContext();
  let instanceId = access.instanceId;
  let traffic = useGatewayTraffic(instanceId, access.config);
  let [query, setQuery] = useGatewayRangeParams({ defaultPreset });
  let [filter, setFilter] = useGatewayFilterParams();
  let range = useGatewayRange(query, { retentionDays: access.config.data?.logRetentionDays });
  let search = useRequestSearch();
  let [requestId, setRequestId] = useRequestPanelParam();
  let [liveState, setLive] = useState(false);

  let custom = query.range.type == 'custom';
  let live = liveState && !custom && !search.value;
  let bounds = { from: range.from, to: range.to };

  let logsQuery: DashboardInstanceAiGatewayInferenceLogsListQuery = search.value
    ? { requestId: search.value, limit: pageSize }
    : {
        ...toFilterQuery(filter),
        from: range.from,
        to: live ? undefined : range.to,
        limit: pageSize
      };

  let setRange = (next: { from: Date; to: Date }) =>
    setQuery({ range: { type: 'custom', from: next.from, to: next.to }, interval: 'auto' });

  let resetRange = () =>
    setQuery({ range: { type: 'preset', preset: defaultPreset }, interval: 'auto' });

  let empty = traffic == 'empty';

  return (
    <GatewayContentLayout>
      <PageHeader
        title="Requests"
        description="Every request made through the gateway, with routing, timing, tokens and cost."
        actions={
          empty ? undefined : (
            <>
              <Button
                size="2"
                variant={live ? 'soft' : 'outline'}
                color={live ? 'blue' : undefined}
                iconLeft={<RiPulseLine />}
                aria-pressed={live}
                disabled={custom || !!search.value}
                title={custom ? 'Live is off for custom ranges' : undefined}
                onClick={() => setLive(current => !current)}
              >
                {live ? 'Live' : 'Go Live'}
              </Button>

              {access.exports ? (
                <Button
                  size="2"
                  variant="outline"
                  iconLeft={<RiDownload2Line />}
                  onClick={() => showCreateExportDialog({ filter, range: bounds })}
                >
                  Export
                </Button>
              ) : null}
            </>
          )
        }
      />

      {!instanceId || traffic == 'loading' ? null : empty ? (
        <GatewayEmptyState
          icon={<RiFileList3Line />}
          title="No requests yet"
          description="Requests show up here a few seconds after your app sends them through the gateway."
          actions={
            <>
              <Button
                size="2"
                variant="outline"
                iconLeft={<RiCodeSSlashLine />}
                onClick={() =>
                  showGatewayQuickstart({ inferenceUrl: access.config.data?.inferenceUrl })
                }
              >
                View Code
              </Button>

              {access.canWrite ? (
                <Link to={createTokenHref(ctx)}>
                  <Button as="span" size="2" iconLeft={<RiKey2Line />}>
                    Create Token
                  </Button>
                </Link>
              ) : null}
            </>
          }
        />
      ) : (
        <GatewayStack $gap={16}>
          <ContentLoggingCallout access={access} />

          <Flex direction="column" gap={10}>
            <GatewayFilterBar
              value={filter}
              onChange={setFilter}
              fields={requestFilterFields(access)}
              searchState={search.state}
              placeholder="Search by request ID or filter…"
            />

            {search.value ? (
              <Text size="1" color="gray600">
                Searching by request ID matches the client’s request ID or the log ID, and
                ignores other filters and the time range.
              </Text>
            ) : (
              <GatewayRangeToolbar
                value={query}
                onChange={setQuery}
                retentionDays={access.config.data?.logRetentionDays}
                hideInterval
              />
            )}
          </Flex>

          {search.value ? null : (
            <TrafficStrip
              instanceId={instanceId}
              filter={filter}
              range={bounds}
              interval={range.interval}
              selection={custom ? bounds : null}
              onRangeChange={setRange}
              onClear={resetRange}
            />
          )}

          <RequestsList
            instanceId={instanceId}
            query={logsQuery}
            live={live}
            panelOpen={!!requestId}
            filtered={hasGatewayFilter(filter)}
            onOpen={setRequestId}
          />
        </GatewayStack>
      )}

      <RequestPanel inferenceLogId={requestId} onClose={() => setRequestId(null)} />
    </GatewayContentLayout>
  );
};

export let AiGatewayRequests = () => {
  let access = useGatewayAccess();

  return renderWithLoader({ scopes: access.scopes })(() =>
    access.canReadLogs ? <RequestsContent access={access} /> : <RequestsNoAccess />
  );
};
