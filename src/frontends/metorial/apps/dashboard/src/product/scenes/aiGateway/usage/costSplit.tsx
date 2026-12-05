import { getChartColor } from '@metorial/chart';
import { renderWithLoader } from '@metorial/data-hooks';
import { Flex, Spacer, Text, theme } from '@metorial/ui';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { GatewayUsageFilter } from '../common/filter/types';
import { formatCount, formatPercent, formatTokens, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { GatewayCard, GatewayCardEmpty } from './card';
import { useGatewayTotals } from './kpis';
import { mergeGatewayFilter, type GatewayUsageTotals } from './series';

let providerColor = getChartColor('blue');

let metorialColor = getChartColor('purple');

let SplitTrack = styled.div`
  display: flex;
  width: 100%;
  height: 10px;
  border-radius: 999px;
  overflow: hidden;
  background: ${theme.colors.gray300};
`;

let SplitPart = styled.span<{ $color: string; $share: number }>`
  width: ${({ $share }) => $share * 100}%;
  background: ${({ $color }) => $color};

  & + & {
    border-left: 2px solid ${theme.colors.background};
  }
`;

let Swatch = styled.span<{ $color: string }>`
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  margin-top: 4px;
  border-radius: 3px;
  background: ${({ $color }) => $color};
`;

let Legend = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px 28px;
`;

let Lines = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let LegendItem = ({
  color,
  title,
  children
}: {
  color: string;
  title: string;
  children: React.ReactNode;
}) => (
  <Flex gap={10} align="start">
    <Swatch $color={color} />
    <Flex direction="column" gap={2}>
      <Text as="span" size="2" weight="strong">
        {title}
      </Text>
      <Text as="span" size="1" color="gray600">
        {children}
      </Text>
    </Flex>
  </Flex>
);

let Line = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Flex justify="space-between" align="center" gap={16} wrap="wrap">
    <Text as="span" size="2" color="gray700">
      {label}
    </Text>
    <Text as="span" size="2" weight="medium">
      {children}
    </Text>
  </Flex>
);

let MaybeLink = ({ to, children }: { to: string | null; children: React.ReactNode }) =>
  to ? <Link to={to}>{children}</Link> : <>{children}</>;

let SplitContent = ({
  total,
  filter,
  range,
  caching,
  guardrails,
  canReadLogs
}: {
  total: GatewayUsageTotals;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  caching: boolean;
  guardrails: boolean;
  canReadLogs: boolean;
}) => {
  let links = useGatewayLinks();
  let requestsWith = (extra: GatewayUsageFilter) =>
    canReadLogs ? links.requestsFor(mergeGatewayFilter(filter, extra), range) : null;

  let provider = Math.max(0, total.customerCostUsd);
  let metorial = Math.max(0, total.metorialCostUsd);
  let billed = provider + metorial;
  let share = (value: number) => (billed > 0 ? value / billed : 0);

  return (
    <>
      {billed > 0 ? (
        <>
          <SplitTrack role="img" aria-label="Spend by who bills it">
            {provider > 0 ? (
              <SplitPart $color={providerColor} $share={share(provider)} />
            ) : null}
            {metorial > 0 ? (
              <SplitPart $color={metorialColor} $share={share(metorial)} />
            ) : null}
          </SplitTrack>

          <Spacer height={12} />
        </>
      ) : null}

      <Legend>
        <LegendItem
          color={providerColor}
          title={`${formatUsd(provider)} · ${formatPercent(share(provider), { precision: 0 })}`}
        >
          Billed by your providers on your own connections.
        </LegendItem>

        <LegendItem
          color={metorialColor}
          title={`${formatUsd(metorial)} · ${formatPercent(share(metorial), { precision: 0 })}`}
        >
          Billed by Metorial for Metorial models and routing decisions run on them.
        </LegendItem>
      </Legend>

      {total.decisionCostUsd > 0 || caching || guardrails ? (
        <>
          <Spacer height={14} />

          <Lines>
            {total.decisionCostUsd > 0 ? (
              <Line label="Routing Decisions">
                {formatUsd(total.decisionCostUsd)} of the total
              </Line>
            ) : null}

            {caching ? (
              <Line label="Response Cache">
                <MaybeLink to={requestsWith({ cacheHit: true })}>
                  {formatCount(total.cacheHits)} {total.cacheHits == 1 ? 'hit' : 'hits'}
                </MaybeLink>
                {` · saved ${formatUsd(total.savedUsd)} · ${formatTokens(
                  total.servedInputTokens
                )} in, ${formatTokens(total.servedOutputTokens)} out served from cache`}
              </Line>
            ) : null}

            {guardrails ? (
              <Line label="Guardrails">
                <MaybeLink to={requestsWith({ guardrailAction: 'block' })}>
                  {formatCount(total.guardrailBlocked)} blocked
                </MaybeLink>
                {' · '}
                <MaybeLink to={requestsWith({ guardrailAction: 'flag' })}>
                  {formatCount(total.guardrailFlagged)} flagged
                </MaybeLink>
              </Line>
            ) : null}
          </Lines>
        </>
      ) : null}
    </>
  );
};

export let GatewayCostSplit = ({
  instanceId,
  filter,
  range,
  caching,
  guardrails,
  canReadLogs
}: {
  instanceId: string;
  filter: GatewayUsageFilter;
  range: { from: Date; to: Date };
  caching: boolean;
  guardrails: boolean;
  canReadLogs: boolean;
}) => {
  let totals = useGatewayTotals({ instanceId, filter, range });

  return (
    <GatewayCard title="Cost Split" description="Who bills the spend in this range.">
      {renderWithLoader({ totals })(({ totals }) =>
        totals.data.total.requests ? (
          <SplitContent
            total={totals.data.total}
            filter={filter}
            range={range}
            caching={caching}
            guardrails={guardrails}
            canReadLogs={canReadLogs}
          />
        ) : (
          <GatewayCardEmpty>No requests in this range.</GatewayCardEmpty>
        )
      )}
    </GatewayCard>
  );
};
