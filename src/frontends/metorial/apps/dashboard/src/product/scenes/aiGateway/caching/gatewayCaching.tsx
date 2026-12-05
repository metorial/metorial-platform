import { renderWithLoader, useForm } from '@metorial/data-hooks';
import {
  MetricChartCard,
  MetricsGrid,
  MetricTile,
  MetricTileGrid,
  type MetricsQuery
} from '@metorial/metrics-page';
import {
  useAiGatewayUsageBreakdown,
  useUpdateAiGatewayCustomRules,
  useAiGatewayUsageTimeline,
  usePurgeAiGatewayCache
} from '@metorial/state';
import {
  Button,
  Callout,
  confirm,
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
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { useGatewayRange, useGatewayRangeParams } from '../common/filter/range';
import { GatewayRangeToolbar } from '../common/filter/rangeToolbar';
import { formatCount, formatDurationMs, formatPercent, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ControlWidth, SettingRow, SettingRows } from '../settings/settingRow';
import { responseCacheOf, type RulesetConfig, zdrRequiredOf } from '../rules/rulesetConfig';
import { SaveChangesButton } from '../settings/saveChangesButton';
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
  rules,
  canWrite
}: {
  instanceId: string;
  rules: RulesetConfig | null;
  canWrite: boolean;
}) => {
  let update = useUpdateAiGatewayCustomRules();
  let initialValues: ResponseCacheValues = responseCacheOf(rules);

  let form = useForm<ResponseCacheValues, {}>({
    initialValues,
    updateInitialValues: true,
    onSubmit: async values => {
      await update.mutate({
        instanceId,
        scope: 'instance',
        config: {
          responseCache: {
            ...values,
            ...(rules?.responseCache?.enforced ? { enforced: true } : {})
          }
        }
      });
    }
  });

  let values = form.values;
  let zdrRequired = zdrRequiredOf(rules);

  return (
    <>
      <Box
        title="Response Cache"
        description="Exact-match caching at the gateway, separate from providers' prompt caching. This is the global rule; rulesets can change it."
      >
        {zdrRequired ? (
          <>
            <Callout color="orange">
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
        <SaveChangesButton
          dirty={form.dirty}
          saving={update.isLoading}
          saved={update.isSuccess}
          onSave={() => void form.submitForm()}
          error={<update.RenderError />}
        />
      ) : null}
    </>
  );
};

export let PurgeCacheButton = () => {
  let access = useGatewayAccess();
  let purge = usePurgeAiGatewayCache();

  if (!access.canWrite || !access.instanceId) return null;

  let instanceId = access.instanceId;

  return (
    <Button
      type="button"
      size="2"
      loading={purge.isLoading}
      onClick={() =>
        confirm({
          title: 'Purge Instance Cache',
          description:
            'Remove every cached response on this instance? The next matching requests go to the provider again.',
          confirmText: 'Purge Cache',
          onConfirm: async () => {
            let [res] = await purge.mutate({ instanceId });

            if (res) {
              toast.success(
                `Purged ${formatCount(res.purgedCount)} cached ${res.purgedCount == 1 ? 'response' : 'responses'}`
              );
            }
          }
        })
      }
    >
      Purge Cache
    </Button>
  );
};

export let GatewayCaching = () => {
  let access = useGatewayAccess();
  let [query, setQuery] = useGatewayRangeParams();

  return renderWithLoader({ config: access.config, globalRules: access.globalRules })(
    ({ config, globalRules }) => (
      <Stack>
        <CacheStats
          instanceId={access.instanceId!}
          query={query}
          setQuery={setQuery}
          retentionDays={config.data.logRetentionDays}
        />

        {!access.canWrite ? (
          <Callout color="gray">
            You can view cache settings, but changing them needs write access to the AI
            gateway.
          </Callout>
        ) : null}

        <ResponseCacheForm
          instanceId={access.instanceId!}
          rules={globalRules.data.items[0]?.config ?? null}
          canWrite={access.canWrite}
        />
      </Stack>
    )
  );
};
