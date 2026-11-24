import { renderWithLoader, useForm } from '@metorial/data-hooks';
import {
  MetricChartCard,
  MetricsGrid,
  MetricTile,
  MetricTileGrid,
  type MetricsQuery
} from '@metorial/metrics-page';
import {
  useAiGatewayConfig,
  useAiGatewayUsageBreakdown,
  useAiGatewayUsageTimeline,
  usePurgeAiGatewayCache
} from '@metorial/state';
import {
  Button,
  Callout,
  confirm,
  Flex,
  OptionToggle,
  Select,
  Spacer,
  Switch,
  Text,
  theme,
  toast
} from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiArrowRightLine } from '@remixicon/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { useGatewayRange, useGatewayRangeParams } from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import { formatCount, formatDurationMs, formatPercent, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { TokenPicker } from '../common/pickers';
import { ControlWidth, SettingRow, SettingRows } from '../settings/settingRow';
import type { GatewayConfig } from '../settings/settingsForm';
import { UnsavedChangesBar } from '../settings/unsavedChangesBar';
import {
  type CacheScope,
  getCacheStats,
  getCacheTimelineSeries,
  type ResponseCacheValues,
  ttlItems
} from './cacheStats';

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let Mono = styled.code`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray900};
`;

let PurgeRow = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 10px;

  & > :first-child {
    flex: 1;
    max-width: 360px;
  }
`;

let scopeItems: { id: CacheScope; label: string }[] = [
  { id: 'token', label: 'Per Token' },
  { id: 'instance', label: 'Instance' }
];

let scopeDescriptions: Record<CacheScope, string> = {
  token: 'Each token only reuses responses it stored itself.',
  instance:
    'Tokens share cached responses. A hit is attributed to the token that made the request, while the stored entry belongs to the token that first cached it.'
};

let CacheStats = ({
  instanceId,
  query,
  setQuery,
  retentionDays
}: {
  instanceId: string;
  query: MetricsQuery;
  setQuery: (query: MetricsQuery) => void;
  retentionDays: number;
}) => {
  let links = useGatewayLinks();
  let range = useGatewayRange(query, { retentionDays });

  let all = useAiGatewayUsageBreakdown(instanceId, { from: range.from, to: range.to });
  let hits = useAiGatewayUsageBreakdown(instanceId, {
    from: range.from,
    to: range.to,
    cacheHit: true
  });
  let allTimeline = useAiGatewayUsageTimeline(instanceId, {
    from: range.from,
    to: range.to,
    interval: range.interval
  });
  let hitTimeline = useAiGatewayUsageTimeline(instanceId, {
    from: range.from,
    to: range.to,
    interval: range.interval,
    cacheHit: true
  });

  let stats = all.data ? getCacheStats(all.data.total) : null;
  let overallLatency = all.data?.total.latencyMs.avg;
  let hitLatency = hits.data?.total.latencyMs.avg;
  let series =
    allTimeline.data && hitTimeline.data
      ? getCacheTimelineSeries(allTimeline.data.buckets, hitTimeline.data.buckets)
      : [];

  return (
    <>
      <GatewayRangeToolbar value={query} onChange={setQuery} retentionDays={retentionDays} />

      <MetricTileGrid>
        <MetricTile
          title="Cache Hit Rate"
          loading={!stats}
          value={stats ? formatPercent(stats.hitRate) : undefined}
          context={stats ? `${formatCount(stats.hits)} hits` : undefined}
          href={links.requestsFor({ cacheHit: true }, query)}
        />
        <MetricTile
          title="Saved"
          loading={!stats}
          value={stats ? formatUsd(stats.savedUsd) : undefined}
          context="What the cached requests would have cost"
        />
        <MetricTile
          title="Avg Hit Latency"
          loading={!hits.data}
          value={hits.data ? formatDurationMs(hitLatency) : undefined}
          context={
            overallLatency != null ? `${formatDurationMs(overallLatency)} overall` : undefined
          }
        />
        <MetricTile
          title="Provider Prompt Cache"
          loading={!stats}
          value={stats ? formatPercent(stats.promptCacheRate) : undefined}
          context="Of input tokens, cached by providers"
        />
      </MetricTileGrid>

      <MetricsGrid>
        <MetricChartCard
          title="Cache Hits"
          description="Requests served from the response cache, against all requests."
          span="full"
          series={series}
          xAxis="time"
          domain={range}
          yMin={0}
          valueFormatter={value => formatCount(value)}
          actions={
            <Link to={links.requestsFor({ cacheHit: true }, query)}>
              <Button
                type="button"
                variant="outline"
                size="1"
                iconRight={<RiArrowRightLine />}
              >
                View Cached Requests
              </Button>
            </Link>
          }
        />
      </MetricsGrid>
    </>
  );
};

let ResponseCacheForm = ({
  instanceId,
  config,
  canWrite
}: {
  instanceId: string;
  config: GatewayConfig;
  canWrite: boolean;
}) => {
  let update = useAiGatewayConfig(instanceId).useUpdateMutator();
  let initialValues: ResponseCacheValues = {
    enabled: config.settings.caching.enabled,
    ttlSeconds: config.settings.caching.ttlSeconds,
    scope: config.settings.caching.scope
  };

  let form = useForm<ResponseCacheValues, {}>({
    initialValues,
    updateInitialValues: true,
    onSubmit: async values => {
      await update.mutate({ settings: { caching: values } });
    }
  });

  let values = form.values;
  let zdrRequired = config.settings.zeroDataRetention.required;

  return (
    <>
      <Box
        title="Response Cache"
        description="Exact-match caching at the gateway, separate from providers' prompt caching."
      >
        {zdrRequired ? (
          <>
            <Callout color="yellow">
              Zero data retention is required for this instance, so responses can't be cached.
              Turn it off in Settings to use the response cache.
            </Callout>
            <Spacer size={12} />
          </>
        ) : null}

        <SettingRows>
          <SettingRow
            title="Enable Response Caching"
            description="Identical requests (model, messages, parameters) return the cached response. Streaming responses are replayed."
          >
            <Switch
              label="Enable response caching"
              hideLabel
              checked={values.enabled}
              disabled={!canWrite || (zdrRequired && !values.enabled)}
              onCheckedChange={checked => form.setFieldValue('enabled', checked)}
            />
          </SettingRow>

          <SettingRow title="Time to Live" description="How long a cached response is reused.">
            <ControlWidth>
              <Select
                label="Time to live"
                hideLabel
                size="2"
                value={String(values.ttlSeconds)}
                disabled={!canWrite}
                items={ttlItems(initialValues.ttlSeconds)}
                onChange={value => form.setFieldValue('ttlSeconds', Number(value))}
              />
            </ControlWidth>
          </SettingRow>

          <SettingRow title="Scope" description={scopeDescriptions[values.scope]}>
            <OptionToggle
              ariaLabel="Cache scope"
              size="2"
              items={scopeItems}
              value={values.scope}
              disabled={!canWrite}
              onChange={value => form.setFieldValue('scope', value)}
            />
          </SettingRow>

          <SettingRow
            title="Per-Request Control"
            description={
              <>
                Clients can send <Mono>x-metorial-cache: skip</Mono> to bypass the cache or{' '}
                <Mono>x-metorial-cache: refresh</Mono> to replace the entry, and{' '}
                <Mono>x-metorial-cache-ttl</Mono> (seconds, up to the TTL above) to cache for
                less time.
              </>
            }
          >
            <Text size="2" color="gray600">
              Headers
            </Text>
          </SettingRow>
        </SettingRows>
      </Box>

      {canWrite ? (
        <UnsavedChangesBar
          dirty={form.dirty}
          saving={update.isLoading}
          saved={update.isSuccess}
          onDiscard={() => form.resetForm({ values: initialValues })}
          onSave={() => void form.submitForm()}
          error={<update.RenderError />}
        />
      ) : null}
    </>
  );
};

let PurgeBox = ({ instanceId }: { instanceId: string }) => {
  let purge = usePurgeAiGatewayCache();
  let [tokenId, setTokenId] = useState<string | null>(null);
  let [tokenName, setTokenName] = useState<string | null>(null);
  let [purging, setPurging] = useState<'instance' | 'token' | null>(null);

  let run = async (target: 'instance' | 'token') => {
    setPurging(target);
    let [res] = await purge.mutate({
      instanceId,
      ...(target == 'token' && tokenId ? { tokenId } : {})
    });
    setPurging(null);

    if (res) {
      toast.success(
        `Purged ${formatCount(res.purgedCount)} cached ${res.purgedCount == 1 ? 'response' : 'responses'}`
      );
    }
  };

  return (
    <Box
      title="Purge"
      description="Remove cached responses now. New requests are cached again while caching is on."
    >
      <Flex direction="column" gap={20}>
        <PurgeRow>
          <TokenPicker
            instanceId={instanceId}
            label="Purge a Token's Cache"
            size="2"
            value={tokenId}
            onChange={(value, item) => {
              setTokenId(value);
              setTokenName(item?.label ?? null);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="2"
            disabled={!tokenId}
            loading={purging == 'token'}
            onClick={() =>
              confirm({
                title: 'Purge Token Cache',
                description: `Remove every cached response stored by ${tokenName ?? 'this token'}?`,
                confirmText: 'Purge',
                onConfirm: () => void run('token')
              })
            }
          >
            Purge Token Cache
          </Button>
        </PurgeRow>

        <Flex align="center" justify="space-between" gap={16} wrap="wrap">
          <Flex direction="column" gap={4}>
            <Text size="2" weight="strong">
              Purge Instance Cache
            </Text>
            <Text size="2" color="gray600">
              Removes every cached response for every token on this instance.
            </Text>
          </Flex>
          <Button
            type="button"
            color="red"
            size="2"
            loading={purging == 'instance'}
            onClick={() =>
              confirm({
                title: 'Purge Instance Cache',
                description:
                  'Remove every cached response on this instance? The next matching requests go to the provider again.',
                confirmText: 'Purge Cache',
                onConfirm: () => void run('instance')
              })
            }
          >
            Purge Instance Cache
          </Button>
        </Flex>
      </Flex>
    </Box>
  );
};

export let GatewayCaching = () => {
  let access = useGatewayAccess();
  let [query, setQuery] = useGatewayRangeParams();

  return renderWithLoader({ config: access.config })(({ config }) => (
    <Stack>
      <CacheStats
        instanceId={access.instanceId!}
        query={query}
        setQuery={setQuery}
        retentionDays={config.data.logRetentionDays}
      />

      {!access.canWrite ? (
        <Callout color="gray">
          You can view cache settings, but changing them needs write access to the AI gateway.
        </Callout>
      ) : null}

      <ResponseCacheForm
        instanceId={access.instanceId!}
        config={config.data}
        canWrite={access.canWrite}
      />

      {access.canWrite ? <PurgeBox instanceId={access.instanceId!} /> : null}
    </Stack>
  ));
};
