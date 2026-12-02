import { getChartColor } from '@metorial/chart';
import { Callout, Datalist, theme } from '@metorial/ui';
import { Table } from '@metorial/ui-product';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { Mono, Muted } from './parts';
import {
  dialectLabels,
  errorStageLabels,
  formatCacheTtl,
  getTimingBreakdown,
  guardrailActionLabels,
  guardrailCheckLabels,
  operationLabels,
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

let ledgerColors = {
  input: theme.colors.gray500,
  cacheRead: getChartColor('green'),
  cacheWrite: getChartColor('purple'),
  output: getChartColor('blue'),
  reasoning: getChartColor('cyan')
};

let Track = styled.div<{ $height?: number }>`
  display: flex;
  width: 100%;
  height: ${p => p.$height ?? 10}px;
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
  display: inline-block;
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: ${({ $color }) => $color};
`;

let Figures = styled.div`
  display: flex;
  flex-wrap: wrap;
  border-top: 1px solid ${theme.colors.gray300};
  border-bottom: 1px solid ${theme.colors.gray300};
`;

let Figure = styled.div`
  flex: 1 1 120px;
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 10px 16px;
  border-left: 1px solid ${theme.colors.gray300};

  &:first-child {
    padding-left: 0;
    border-left: none;
  }

  strong {
    font-size: 18px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: ${theme.colors.foreground};
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  span {
    font-size: 12px;
    color: ${theme.colors.gray600};
  }
`;

let TimingRoot = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

let Markers = styled.div<{ $rows: number }>`
  position: relative;
  height: ${({ $rows }) => $rows * 16}px;
  font-size: 11px;
  color: ${theme.colors.gray600};
`;

let Marker = styled.span<{ $at: number; $row: number }>`
  position: absolute;
  top: ${({ $row }) => $row * 16}px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  ${({ $at }) =>
    $at < 0.12
      ? `left: ${$at * 100}%;`
      : $at > 0.82
        ? `right: ${(1 - $at) * 100}%;`
        : `left: ${$at * 100}%; transform: translateX(-50%);`}
`;

let Legend = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 18px;
  font-size: 12px;
  color: ${theme.colors.gray700};

  & > span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  strong {
    font-weight: 600;
    color: ${theme.colors.foreground};
    font-variant-numeric: tabular-nums;
  }
`;

let Ledger = styled.div`
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 6px 12px;
  font-size: 13px;
  color: ${theme.colors.gray800};
`;

let LedgerNumber = styled.span<{ $muted?: boolean; $total?: boolean }>`
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  color: ${p => (p.$muted ? theme.colors.gray600 : theme.colors.foreground)};
  font-weight: ${p => (p.$total ? 600 : 400)};
`;

let LedgerTotal = styled.span`
  grid-column: 1 / -1;
  height: 1px;
  background: ${theme.colors.gray300};
`;

let Note = styled.div`
  font-size: 12px;
  line-height: 1.5;
  color: ${theme.colors.gray600};
`;

export let formatExactTime = (date: Date | string) => exactTime.format(new Date(date));

let listJoin = (items: string[]) =>
  items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;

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
      <Callout color="orange">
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

export let CacheCallout = ({
  log,
  onOpenRequest
}: {
  log: AiGatewayInferenceLog;
  onOpenRequest: (id: string) => void;
}) => {
  let links = useGatewayLinks();
  let cache = log.cache;
  if (!cache?.hit) return null;

  return (
    <Callout color="gray">
      <strong>Served from the response cache.</strong> The cached response was{' '}
      {formatDurationMs(cache.ageMs)} old and saved {formatUsd(cache.savedUsd)}. It came from{' '}
      <Link
        to={links.requestHref(cache.sourceLogId)}
        onClick={event => {
          event.preventDefault();
          onOpenRequest(cache.sourceLogId);
        }}
      >
        this request
      </Link>
      .
    </Callout>
  );
};

export let RequestFigures = ({ log }: { log: AiGatewayInferenceLog }) => {
  let breakdown = getTimingBreakdown(log.timing, log.usage?.output.total);
  let usage = log.usage ?? log.cache?.servedUsage ?? null;

  return (
    <Figures>
      <Figure>
        <strong>{formatDurationMs(breakdown.totalMs)}</strong>
        <span>Duration</span>
      </Figure>
      {breakdown.offsets.firstTokenMs !== null ? (
        <Figure>
          <strong>{formatDurationMs(breakdown.offsets.firstTokenMs)}</strong>
          <span>Time to First Token</span>
        </Figure>
      ) : null}
      {usage ? (
        <Figure>
          <strong>
            {formatTokens(usage.input.total)} → {formatTokens(usage.output.total)}
          </strong>
          <span>Tokens In → Out</span>
        </Figure>
      ) : null}
      <Figure>
        <strong>{formatUsd(log.cost.totalUsd)}</strong>
        <span>Cost</span>
      </Figure>
    </Figures>
  );
};

export let RequestTiming = ({ log }: { log: AiGatewayInferenceLog }) => {
  let breakdown = getTimingBreakdown(log.timing, log.usage?.output.total);

  if (log.cache?.hit) {
    return <Note>Served from cache in {formatDurationMs(breakdown.totalMs)}.</Note>;
  }

  if (!breakdown.upstream) {
    return (
      <Note>
        {log.status == 'rejected' ? 'Rejected' : 'Ended'} in{' '}
        {formatDurationMs(breakdown.totalMs)}, never sent to a provider.
      </Note>
    );
  }

  let total = breakdown.segments.reduce((sum, segment) => sum + segment.ms, 0);
  let at = (ms: number) => (total > 0 ? Math.min(Math.max(ms / total, 0), 1) : 0);
  let markersOverlap =
    breakdown.offsets.upstreamMs !== null &&
    breakdown.offsets.firstTokenMs !== null &&
    at(breakdown.offsets.firstTokenMs) - at(breakdown.offsets.upstreamMs) < 0.3;

  return (
    <TimingRoot>
      <Track role="img" aria-label="Request timing">
        {breakdown.segments.map(segment => (
          <Segment
            key={segment.id}
            $color={segmentColors[segment.id]}
            $share={total > 0 ? segment.ms / total : 0}
          />
        ))}
      </Track>

      <Markers $rows={markersOverlap ? 2 : 1}>
        {breakdown.offsets.upstreamMs !== null ? (
          <Marker $at={at(breakdown.offsets.upstreamMs)} $row={0}>
            Sent +{formatDurationMs(breakdown.offsets.upstreamMs)}
          </Marker>
        ) : null}
        {breakdown.offsets.firstTokenMs !== null ? (
          <Marker $at={at(breakdown.offsets.firstTokenMs)} $row={markersOverlap ? 1 : 0}>
            First token +{formatDurationMs(breakdown.offsets.firstTokenMs)}
          </Marker>
        ) : null}
      </Markers>

      <Legend>
        {breakdown.segments.map(segment => (
          <span key={segment.id}>
            <Swatch $color={segmentColors[segment.id]} />
            {segment.label}
            <strong>{formatDurationMs(segment.ms)}</strong>
          </span>
        ))}
        {breakdown.tokensPerSecond ? (
          <span>{Math.round(breakdown.tokensPerSecond)} output tokens per second</span>
        ) : null}
      </Legend>
    </TimingRoot>
  );
};

type LedgerRow = {
  id: keyof typeof ledgerColors;
  label: string;
  tokens: number;
  usd: number | null;
};

let cacheWriteLabel = (usage: Usage) => {
  let ttls = usage.input.cacheWrite.byTtl;
  if (!ttls.length) return 'Cache Write';
  return `Cache Write (${ttls.map(entry => formatCacheTtl(entry.ttl).toLowerCase()).join(', ')})`;
};

let ledgerRows = (usage: Usage, billed: AiGatewayInferenceLog['billedCost']): LedgerRow[] => [
  {
    id: 'input',
    label: 'Input, Not Cached',
    tokens: usage.input.noCache,
    usd: billed?.components.input ?? null
  },
  {
    id: 'cacheRead',
    label: 'Cache Read',
    tokens: usage.input.cacheRead,
    usd: billed?.components.cacheRead ?? null
  },
  {
    id: 'cacheWrite',
    label: cacheWriteLabel(usage),
    tokens: usage.input.cacheWrite.total,
    usd: billed?.components.cacheWrite ?? null
  },
  {
    id: 'output',
    label: 'Output',
    tokens: usage.output.text,
    usd: billed?.components.output ?? null
  },
  {
    id: 'reasoning',
    label: 'Reasoning',
    tokens: usage.output.reasoning,
    usd: billed?.components.reasoning ?? null
  }
];

let unusedNames: Partial<Record<LedgerRow['id'], string>> = {
  cacheRead: 'cache reads',
  cacheWrite: 'cache writes',
  reasoning: 'reasoning'
};

export let TokenLedger = ({ log }: { log: AiGatewayInferenceLog }) => {
  let hit = !!log.cache?.hit;
  let usage = hit ? log.cache!.servedUsage : log.usage;
  let billed = hit ? null : log.billedCost;
  let rows = usage ? ledgerRows(usage, billed) : [];
  let used = rows.filter(row => row.tokens > 0 || (row.usd ?? 0) > 0);
  let unused = rows.filter(row => !used.includes(row) && unusedNames[row.id]);
  let totalTokens = used.reduce((sum, row) => sum + row.tokens, 0);

  let billedBy = log.route
    ? log.route.connectionOwner == 'platform'
      ? 'Metorial'
      : 'your provider'
    : null;

  let notes = [
    hit
      ? 'Served from cache, so nothing was billed. Token counts are from the source request.'
      : null,
    unused.length ? `No ${listJoin(unused.map(row => unusedNames[row.id]!))}.` : null,
    billed && billedBy
      ? `Priced from ${pricingSourceLabels[billed.pricingSource]}, billed by ${billedBy}.`
      : null
  ].filter(Boolean);

  return (
    <>
      {billed && !billed.priced ? (
        <Callout color="orange">
          No price is known for{' '}
          {billed.unpricedComponents
            .map(component => unpricedComponentLabels[component] ?? component)
            .join(', ')}{' '}
          tokens, so they count as $0.
        </Callout>
      ) : null}

      {totalTokens > 0 ? (
        <Track $height={8} role="img" aria-label="Token breakdown">
          {used
            .filter(row => row.tokens > 0)
            .map(row => (
              <Segment
                key={row.id}
                $color={ledgerColors[row.id]}
                $share={row.tokens / totalTokens}
              />
            ))}
        </Track>
      ) : null}

      {usage || log.cost.totalUsd > 0 ? (
        <Ledger>
          {used.map(row => (
            <React.Fragment key={row.id}>
              <Swatch $color={ledgerColors[row.id]} />
              <span>{row.label}</span>
              <LedgerNumber>{formatTokens(row.tokens)}</LedgerNumber>
              <LedgerNumber $muted>{row.usd === null ? '—' : formatUsd(row.usd)}</LedgerNumber>
            </React.Fragment>
          ))}

          {log.cost.decisionUsd > 0 ? (
            <>
              <span />
              <span>Routing Decision</span>
              <span />
              <LedgerNumber $muted>{formatUsd(log.cost.decisionUsd)}</LedgerNumber>
            </>
          ) : null}

          <LedgerTotal />
          <span />
          <LedgerNumber as="span" $total style={{ textAlign: 'left' }}>
            Total
          </LedgerNumber>
          <LedgerNumber $total>{usage ? formatTokens(totalTokens) : ''}</LedgerNumber>
          <LedgerNumber $total>{formatUsd(log.cost.totalUsd)}</LedgerNumber>
        </Ledger>
      ) : (
        <Muted>No tokens used.</Muted>
      )}
    </>
  );
};

export let RequestGuardrails = ({
  guardrails
}: {
  guardrails: NonNullable<AiGatewayInferenceLog['guardrails']>;
}) => (
  <>
    {guardrails.matches.length ? (
      <Table
        transparentHeader
        headers={['Check', 'Type', 'Direction', 'Action', 'Matches']}
        data={guardrails.matches.map(match => [
          guardrailCheckLabels[match.check] ?? match.check,
          match.type,
          match.direction == 'input' ? 'Prompt' : 'Response',
          guardrailActionLabels[match.action] ?? match.action,
          String(match.count)
        ])}
      />
    ) : (
      <Muted>No matches.</Muted>
    )}
  </>
);

export let RequestDetails = ({ log }: { log: AiGatewayInferenceLog }) => {
  let links = useGatewayLinks();

  return (
    <>
      <Datalist
        items={[
          { label: 'Request ID', value: <span>{log.id}</span> },
          {
            label: 'API',
            value: `${dialectLabels[log.dialect]} (${operationLabels[log.operation]})`
          },
          {
            label: 'Token',
            value: log.token ? (
              <Link to={links.tokenHref(log.token.id)}>{log.token.name}</Link>
            ) : (
              <span>{log.tokenId}</span>
            )
          },
          ...(log.consumer
            ? [{ label: 'Consumer', value: `${log.consumer.name} · ${log.consumer.email}` }]
            : []),
          { label: 'Source', value: sourceLabels[log.source] },
          ...(log.request.maxOutputTokens
            ? [{ label: 'Max Output', value: formatTokens(log.request.maxOutputTokens) }]
            : []),
          ...(log.requestId
            ? [{ label: 'Client Request ID', value: <span>{log.requestId}</span> }]
            : []),
          ...(log.request.userAgent
            ? [{ label: 'User Agent', value: <span>{log.request.userAgent}</span> }]
            : []),
          ...(log.cache && !log.cache.hit ? [{ label: 'Response Cache', value: 'Miss' }] : [])
        ]}
      />
    </>
  );
};

export let RequestMetadata = ({ metadata }: { metadata: [string, unknown][] }) => (
  <>
    <Datalist
      items={metadata.map(([key, value]) => ({
        label: <span>{key}</span>,
        value: <span>{String(value)}</span>
      }))}
    />
    <Note>Sent in the x-metorial-metadata header. Rules read it as metadata.*.</Note>
  </>
);

export let hasGuardrailMatches = (log: AiGatewayInferenceLog) =>
  !!log.guardrails && (log.guardrails.blocked || log.guardrails.matches.length > 0);
