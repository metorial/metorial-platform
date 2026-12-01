import { getChartColor } from '@metorial/chart';
import { Callout, Datalist, Flex, Text, theme } from '@metorial/ui';
import { Table } from '@metorial/ui-product';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { GatewayCard, GatewayGrid, GatewayStack } from '../usage/card';
import { Mono, Muted } from './parts';
import {
  errorStageLabels,
  formatCacheTtl,
  getTimingBreakdown,
  guardrailActionLabels,
  guardrailCheckLabels,
  pricingSourceLabels,
  sourceLabels,
  unpricedComponentLabels,
  type AiGatewayInferenceLog,
  type GatewayTimingSegment
} from './summary';

type Usage = NonNullable<AiGatewayInferenceLog['usage']>;

let exactTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'medium'
});

let segmentColors: Record<GatewayTimingSegment['id'], string> = {
  gateway: theme.colors.gray500,
  waiting: getChartColor('orange'),
  generating: getChartColor('blue')
};

let Track = styled.div`
  display: flex;
  width: 100%;
  height: 12px;
  border-radius: 999px;
  overflow: hidden;
  background: ${theme.colors.gray300};
`;

let Segment = styled.span<{ $color: string; $share: number }>`
  width: ${({ $share }) => Math.max($share * 100, 0.5)}%;
  background: ${({ $color }) => $color};

  & + & {
    border-left: 2px solid ${theme.colors.background};
  }
`;

let Swatch = styled.span<{ $color: string }>`
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: ${({ $color }) => $color};
`;

let Figure = styled.span`
  font-variant-numeric: tabular-nums;
`;

export let formatExactTime = (date: Date | string) => exactTime.format(new Date(date));

export let ErrorCallouts = ({ log }: { log: AiGatewayInferenceLog }) => {
  if (!log.error) return null;

  let meta = [
    log.error.stage ? errorStageLabels[log.error.stage] : null,
    log.error.httpStatus ? `HTTP ${log.error.httpStatus}` : null,
    log.error.providerCode ? `Provider code ${log.error.providerCode}` : null,
    log.error.param ? `Parameter ${log.error.param}` : null
  ].filter(Boolean);

  if (log.status == 'rejected') {
    let who = log.guardrails?.blocked
      ? 'A guardrail blocked this request'
      : log.error.stage == 'limits'
        ? 'A limit rejected this request'
        : 'The gateway rejected this request';

    return (
      <Callout color="yellow">
        <strong>{who}.</strong> {log.error.message}
        {meta.length ? <> · {meta.join(' · ')}</> : null}
      </Callout>
    );
  }

  return (
    <Callout color="red">
      <strong>
        <Mono>{log.error.code}</Mono>
      </strong>{' '}
      {log.error.message}
      {meta.length ? <> · {meta.join(' · ')}</> : null}
    </Callout>
  );
};

let Timing = ({ log }: { log: AiGatewayInferenceLog }) => {
  let breakdown = getTimingBreakdown(log.timing, log.usage?.output.total);

  if (log.cache?.hit) {
    return (
      <GatewayCard title="Timing">
        <Text size="2">Served from cache in {formatDurationMs(breakdown.totalMs)}.</Text>
      </GatewayCard>
    );
  }

  if (!breakdown.upstream) {
    return (
      <GatewayCard title="Timing">
        <Text size="2">
          {log.status == 'rejected' ? 'Rejected' : 'Ended'} in{' '}
          {formatDurationMs(breakdown.totalMs)}, never sent to a provider.
        </Text>
      </GatewayCard>
    );
  }

  let total = breakdown.segments.reduce((sum, segment) => sum + segment.ms, 0);

  return (
    <GatewayCard
      title="Timing"
      description={`${formatDurationMs(breakdown.totalMs)} in total`}
    >
      <Flex direction="column" gap={12}>
        <Track role="img" aria-label="Request timing">
          {breakdown.segments.map(segment => (
            <Segment
              key={segment.id}
              $color={segmentColors[segment.id]}
              $share={total > 0 ? segment.ms / total : 0}
            />
          ))}
        </Track>

        <Flex gap={20} wrap="wrap">
          {breakdown.segments.map(segment => (
            <Flex key={segment.id} align="center" gap={6}>
              <Swatch $color={segmentColors[segment.id]} />
              <Text as="span" size="1" color="gray700">
                {segment.label}
              </Text>
              <Text as="span" size="1" weight="strong">
                <Figure>{formatDurationMs(segment.ms)}</Figure>
              </Text>
            </Flex>
          ))}
        </Flex>

        <Text size="1" color="gray600">
          {[
            breakdown.offsets.upstreamMs !== null
              ? `Sent to the provider at +${formatDurationMs(breakdown.offsets.upstreamMs)}`
              : null,
            breakdown.offsets.firstTokenMs !== null
              ? `first token at +${formatDurationMs(breakdown.offsets.firstTokenMs)}`
              : null,
            `done at +${formatDurationMs(breakdown.offsets.completedMs)}`,
            breakdown.tokensPerSecond
              ? `${Math.round(breakdown.tokensPerSecond)} output tokens per second`
              : null
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Flex>
    </GatewayCard>
  );
};

let usageItems = (usage: Usage) => [
  { label: 'Input', value: formatTokens(usage.input.total) },
  { label: 'Not Cached', value: formatTokens(usage.input.noCache) },
  { label: 'Cache Read', value: formatTokens(usage.input.cacheRead) },
  {
    label: 'Cache Write',
    value: (
      <Flex direction="column" gap={2}>
        <span>{formatTokens(usage.input.cacheWrite.total)}</span>
        {usage.input.cacheWrite.byTtl.map(entry => (
          <Text key={entry.ttl ?? 'default'} as="span" size="1" color="gray600">
            {formatTokens(entry.tokens)} for {formatCacheTtl(entry.ttl)}
          </Text>
        ))}
      </Flex>
    )
  },
  { label: 'Output', value: formatTokens(usage.output.total) },
  { label: 'Text', value: formatTokens(usage.output.text) },
  { label: 'Reasoning', value: formatTokens(usage.output.reasoning) }
];

let Tokens = ({ log }: { log: AiGatewayInferenceLog }) => {
  if (log.cache?.hit) {
    return (
      <GatewayCard title="Tokens" description="Served from cache, $0">
        <Text size="1" color="gray600">
          No provider processed this request. The source request used:
        </Text>
        <Datalist items={usageItems(log.cache.servedUsage)} />
      </GatewayCard>
    );
  }

  return (
    <GatewayCard title="Tokens">
      {log.usage ? <Datalist items={usageItems(log.usage)} /> : <Muted>No tokens used.</Muted>}
    </GatewayCard>
  );
};

let Cost = ({ log }: { log: AiGatewayInferenceLog }) => {
  let billed = log.billedCost;
  let billedBy = log.route
    ? log.route.connectionOwner == 'platform'
      ? 'Metorial'
      : 'Your provider'
    : '—';

  return (
    <GatewayCard title="Cost" description={`${formatUsd(log.cost.totalUsd)} in total`}>
      <GatewayStack $gap={12}>
        {billed && !billed.priced ? (
          <Callout color="yellow">
            No price is known for{' '}
            {billed.unpricedComponents
              .map(component => unpricedComponentLabels[component] ?? component)
              .join(', ')}{' '}
            tokens, so they count as $0.
          </Callout>
        ) : null}

        <Datalist
          items={[
            ...(billed
              ? [
                  { label: 'Input', value: formatUsd(billed.components.input) },
                  { label: 'Cache Read', value: formatUsd(billed.components.cacheRead) },
                  { label: 'Cache Write', value: formatUsd(billed.components.cacheWrite) },
                  { label: 'Output', value: formatUsd(billed.components.output) },
                  { label: 'Reasoning', value: formatUsd(billed.components.reasoning) }
                ]
              : []),
            ...(log.cost.decisionUsd > 0
              ? [{ label: 'Routing Decision', value: formatUsd(log.cost.decisionUsd) }]
              : []),
            {
              label: 'Total',
              value: (
                <Text as="span" size="2" weight="strong">
                  {formatUsd(log.cost.totalUsd)}
                </Text>
              )
            },
            ...(billed
              ? [{ label: 'Pricing', value: pricingSourceLabels[billed.pricingSource] }]
              : []),
            { label: 'Billed By', value: billedBy }
          ]}
        />
      </GatewayStack>
    </GatewayCard>
  );
};

let Cache = ({
  cache,
  onOpenRequest
}: {
  cache: NonNullable<AiGatewayInferenceLog['cache']>;
  onOpenRequest: (id: string) => void;
}) => {
  let links = useGatewayLinks();

  return (
    <GatewayCard title="Response Cache">
      <Datalist
        items={[
          { label: 'Hit', value: cache.hit ? 'Yes' : 'No' },
          { label: 'Age', value: formatDurationMs(cache.ageMs) },
          { label: 'Saved', value: formatUsd(cache.savedUsd) },
          {
            label: 'Source Request',
            value: (
              <Link
                to={links.requestHref(cache.sourceLogId)}
                onClick={event => {
                  event.preventDefault();
                  onOpenRequest(cache.sourceLogId);
                }}
              >
                <Mono>{cache.sourceLogId}</Mono>
              </Link>
            )
          }
        ]}
      />
    </GatewayCard>
  );
};

let Guardrails = ({
  guardrails
}: {
  guardrails: NonNullable<AiGatewayInferenceLog['guardrails']>;
}) => (
  <GatewayCard
    title="Guardrails"
    description={
      guardrails.blocked ? 'A guardrail blocked this request.' : 'Matched without blocking.'
    }
  >
    {guardrails.matches.length ? (
      <Table
        headers={['Check', 'Type', 'Direction', 'Action', 'Matches']}
        data={guardrails.matches.map(match => [
          guardrailCheckLabels[match.check] ?? match.check,
          <Mono key="type">{match.type}</Mono>,
          match.direction == 'input' ? 'Prompt' : 'Response',
          guardrailActionLabels[match.action] ?? match.action,
          String(match.count)
        ])}
      />
    ) : (
      <Muted>No matches.</Muted>
    )}
    {guardrails.truncated ? (
      <Text size="1" color="gray600">
        Only the first matches are listed. Matched values are never stored.
      </Text>
    ) : (
      <Text size="1" color="gray600">
        Matched values are never stored.
      </Text>
    )}
  </GatewayCard>
);

let RequestInfo = ({ log }: { log: AiGatewayInferenceLog }) => (
  <GatewayCard title="Request">
    <Datalist
      items={[
        { label: 'Messages', value: log.request.messageCount ?? '—' },
        { label: 'Tools', value: log.request.toolCount ?? '—' },
        { label: 'Max Output Tokens', value: formatTokens(log.request.maxOutputTokens) },
        {
          label: 'Finish Reason',
          value: log.finishReason ? <Mono>{log.finishReason}</Mono> : '—'
        },
        {
          label: 'Client Request ID',
          value: log.requestId ? <Mono>{log.requestId}</Mono> : '—'
        },
        { label: 'Source', value: sourceLabels[log.source] },
        { label: 'Log Expires', value: formatExactTime(log.expiresAt) }
      ]}
    />
  </GatewayCard>
);

export let RequestOverviewTab = ({
  log,
  onOpenRequest
}: {
  log: AiGatewayInferenceLog;
  onOpenRequest: (id: string) => void;
}) => (
  <GatewayStack $gap={16}>
    <ErrorCallouts log={log} />
    <Timing log={log} />

    <GatewayGrid>
      <Tokens log={log} />
      <Cost log={log} />
    </GatewayGrid>

    {log.cache ? <Cache cache={log.cache} onOpenRequest={onOpenRequest} /> : null}
    {log.guardrails ? <Guardrails guardrails={log.guardrails} /> : null}

    <RequestInfo log={log} />
  </GatewayStack>
);

export let RequestMetadataTab = ({ log }: { log: AiGatewayInferenceLog }) => {
  let links = useGatewayLinks();
  let metadata = Object.entries(log.metadata ?? {});

  return (
    <GatewayStack $gap={16}>
      <GatewayCard
        title="Metadata"
        description="Sent in the x-metorial-metadata header. Rules read it as metadata.*."
      >
        {metadata.length ? (
          <Table
            headers={['Key', 'Value']}
            data={metadata.map(([key, value]) => [
              <Mono key="key">{key}</Mono>,
              <Mono key="value">{value}</Mono>
            ])}
          />
        ) : (
          <Muted>This request had no metadata.</Muted>
        )}
      </GatewayCard>

      <GatewayCard title="Client">
        <Datalist
          items={[
            {
              label: 'Token',
              value: log.token ? (
                <Link to={links.tokenHref(log.token.id)}>{log.token.name}</Link>
              ) : (
                <Mono>{log.tokenId}</Mono>
              )
            },
            {
              label: 'Consumer',
              value: log.consumer ? `${log.consumer.name} · ${log.consumer.email}` : '—'
            },
            {
              label: 'User Agent',
              value: log.request.userAgent ? <Mono>{log.request.userAgent}</Mono> : '—'
            },
            {
              label: 'Client Request ID',
              value: log.requestId ? <Mono>{log.requestId}</Mono> : '—'
            }
          ]}
        />
      </GatewayCard>
    </GatewayStack>
  );
};
