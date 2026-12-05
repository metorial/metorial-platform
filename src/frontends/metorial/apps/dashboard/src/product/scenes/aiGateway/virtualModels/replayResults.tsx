import { Button, OptionToggle, Text, theme } from '@metorial/ui';
import {
  RiArrowDownSLine,
  RiArrowRightLine,
  RiArrowRightSLine,
  RiCloseLine
} from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { formatDurationMs, formatUsd } from '../common/format';
import { ModelChip } from '../common/modelChip';
import { Mono } from './editor/styles';
import {
  formatSignal,
  type ReplayOutcome,
  type ReplayResult,
  type ReplayRoute,
  type ReplaySummary,
  replayOutcome,
  type RouteShift,
  routeShiftKey,
  traceOutcomeLabels
} from './replayResult';

type ResultFilter = ReplayOutcome | 'all';

let outcomeColors: Record<ReplayOutcome, string> = {
  changed: theme.colors.orange600,
  failed: theme.colors.red600,
  same: theme.colors.gray400
};

let Card = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 18px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.background};
`;

let SummaryTop = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 32px;
`;

let Headline = styled.div`
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: ${theme.colors.foreground};
`;

let Stats = styled.div`
  display: flex;
  gap: 28px;
`;

let StatValue = styled.div<{ $color?: string }>`
  font-size: 16px;
  font-weight: 600;
  color: ${p => p.$color ?? theme.colors.foreground};
`;

let Bar = styled.div`
  display: flex;
  gap: 2px;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: ${theme.colors.gray200};
`;

let BarSegment = styled.div<{ $color: string; $share: number }>`
  flex: ${p => p.$share} 0 0;
  background: ${p => p.$color};
`;

let LegendRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
`;

let LegendItem = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: ${theme.colors.gray700};
`;

let LegendSwatch = styled.span<{ $color: string }>`
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: ${p => p.$color};
`;

let LegendNote = styled.span`
  margin-left: auto;
  font-size: 12px;
  color: ${theme.colors.gray600};
`;

let Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

let SectionHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 30px;
`;

let ShiftList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

let ShiftRow = styled.button<{ $active: boolean }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 8px 12px;
  border: 1px solid ${p => (p.$active ? theme.colors.gray700 : theme.colors.gray400)};
  border-radius: 10px;
  background: ${p => (p.$active ? theme.colors.gray200 : theme.colors.background)};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray100};
  }
`;

let ArrowIcon = styled(RiArrowRightLine)`
  width: 16px;
  height: 16px;
  color: ${theme.colors.gray500};
`;

let RouteInline = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

let RouteStack = styled.span`
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
`;

let RuleId = styled(Mono)<{ $highlight?: boolean }>`
  font-size: 12px;
  color: ${p => (p.$highlight ? theme.colors.orange900 : theme.colors.gray600)};
  white-space: nowrap;
`;

let Table = styled.div`
  overflow: hidden;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.background};
`;

let columns = 'minmax(140px, 1fr) minmax(0, 1.3fr) 16px minmax(0, 1.3fr) 18px';

let HeaderRow = styled.div`
  display: grid;
  grid-template-columns: ${columns};
  gap: 12px;
  padding: 8px 14px;
  border-bottom: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.gray100};
  font-size: 12px;
  font-weight: 500;
  color: ${theme.colors.gray600};
`;

let RowWrapper = styled.div`
  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let RowButton = styled.button<{ $open: boolean }>`
  display: grid;
  grid-template-columns: ${columns};
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 14px;
  border: none;
  background: ${p => (p.$open ? theme.colors.gray100 : 'transparent')};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray100};
  }

  & > svg {
    width: 18px;
    height: 18px;
    color: ${theme.colors.gray500};
  }
`;

let RequestCell = styled.span`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  & > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

let Details = styled.div`
  padding: 2px 14px 14px;
  background: ${theme.colors.gray100};
`;

let DetailsGrid = styled.div`
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  align-items: baseline;
  gap: 10px 14px;
  padding: 14px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
`;

let DetailLabel = styled.span`
  font-size: 12px;
  color: ${theme.colors.gray600};
`;

let Chain = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
`;

let TraceStep = styled(Mono)<{ $tone: 'muted' | 'match' | 'error' }>`
  padding: 2px 7px;
  border: 1px solid
    ${p =>
      p.$tone == 'match'
        ? theme.colors.gray700
        : p.$tone == 'error'
          ? theme.colors.red600
          : theme.colors.gray400};
  border-radius: 6px;
  font-size: 12px;
  color: ${p =>
    p.$tone == 'match'
      ? theme.colors.gray900
      : p.$tone == 'error'
        ? theme.colors.red900
        : theme.colors.gray600};
`;

let ChainArrow = styled(RiArrowRightLine)`
  width: 12px;
  height: 12px;
  color: ${theme.colors.gray500};
`;

let DetailActions = styled.div`
  display: flex;
  gap: 8px;
  padding-top: 4px;
`;

let EmptyFilter = styled.div`
  padding: 24px 14px;
  text-align: center;
  font-size: 13px;
  color: ${theme.colors.gray600};
`;

let pluralize = (count: number, word: string) => `${count} ${word}${count == 1 ? '' : 's'}`;

let RouteView = ({
  route,
  compareTo,
  inline
}: {
  route: ReplayRoute;
  compareTo?: ReplayRoute;
  inline?: boolean;
}) => {
  let ruleChanged = !!compareTo && compareTo.ruleId != route.ruleId;
  let Wrapper = inline ? RouteInline : RouteStack;

  return (
    <Wrapper>
      {route.model ? (
        <ModelChip slug={route.model} link={false} />
      ) : (
        <Text as="span" size="2" color="gray600">
          Not routed
        </Text>
      )}
      <RuleId $highlight={ruleChanged}>{route.ruleId ?? 'otherwise'}</RuleId>
    </Wrapper>
  );
};

let decisionNote = (summary: ReplaySummary) => {
  if (!summary.usesDecisionModel) return null;
  if (!summary.decisionCalls)
    return "Logged signals were reused, so the decision model didn't run.";
  return `The decision model ran for ${summary.decisionCalls} of ${pluralize(summary.total, 'request')} whose logged signals couldn't be reused.`;
};

let headline = (summary: ReplaySummary) => {
  if (summary.changed)
    return `${summary.changed} of ${pluralize(summary.total, 'request')} would change`;
  if (summary.failed)
    return `${summary.failed} of ${pluralize(summary.total, 'request')} couldn't be routed`;
  return `No requests would change`;
};

export let ReplaySummaryCard = ({
  summary,
  targetLabel,
  ranAt
}: {
  summary: ReplaySummary;
  targetLabel: string;
  ranAt: Date;
}) => {
  let note = decisionNote(summary);
  let segments = (['changed', 'failed', 'same'] as const).filter(
    outcome => summary[outcome] > 0
  );

  return (
    <Card>
      <SummaryTop>
        <div>
          <Headline>{headline(summary)}</Headline>
          <Text size="2" color="gray600">
            Replayed against {targetLabel} {formatRelativeTime(ranAt)}, compared with how each
            request was routed when it arrived.
          </Text>
        </div>

        <Stats>
          <div>
            <StatValue>{summary.same}</StatValue>
            <Text size="1" color="gray600">
              Unchanged
            </Text>
          </div>
          <div>
            <StatValue $color={summary.failed ? theme.colors.red900 : undefined}>
              {summary.failed}
            </StatValue>
            <Text size="1" color="gray600">
              Failed
            </Text>
          </div>
          <div>
            <StatValue>{formatUsd(summary.decisionCostUsd)}</StatValue>
            <Text size="1" color="gray600">
              Decision Cost
            </Text>
          </div>
        </Stats>
      </SummaryTop>

      <Bar role="img" aria-label={headline(summary)}>
        {segments.map(outcome => (
          <BarSegment
            key={outcome}
            $color={outcomeColors[outcome]}
            $share={summary[outcome]}
          />
        ))}
      </Bar>

      <LegendRow>
        <LegendItem>
          <LegendSwatch $color={outcomeColors.changed} />
          Would change
        </LegendItem>
        <LegendItem>
          <LegendSwatch $color={outcomeColors.failed} />
          Couldn't be routed
        </LegendItem>
        <LegendItem>
          <LegendSwatch $color={outcomeColors.same} />
          Unchanged
        </LegendItem>
        {note && <LegendNote>{note}</LegendNote>}
      </LegendRow>
    </Card>
  );
};

export let RouteShifts = ({
  shifts,
  active,
  onSelect
}: {
  shifts: RouteShift[];
  active: string | null;
  onSelect: (key: string | null) => void;
}) => (
  <Section>
    <SectionHeader>
      <Text size="2" weight="strong">
        Where Traffic Moves
      </Text>
      <Text size="1" color="gray600">
        Select a change to see its requests.
      </Text>
    </SectionHeader>

    <ShiftList>
      {shifts.map(shift => (
        <ShiftRow
          key={shift.key}
          type="button"
          $active={active == shift.key}
          aria-pressed={active == shift.key}
          onClick={() => onSelect(active == shift.key ? null : shift.key)}
        >
          <RouteView route={shift.from} inline />
          <ArrowIcon />
          <RouteView route={shift.to} compareTo={shift.from} inline />
          <Text as="span" size="2" color="gray700">
            {pluralize(shift.count, 'request')}
          </Text>
        </ShiftRow>
      ))}
    </ShiftList>
  </Section>
);

let TraceChain = ({ result }: { result: ReplayResult }) => {
  let replayed = result.replayed;
  if (!replayed) return null;

  return (
    <Chain>
      {replayed.trace.map((step, index) => (
        <React.Fragment key={`${step.ruleId}-${index}`}>
          {index > 0 && <ChainArrow />}
          <TraceStep
            $tone={
              step.outcome == 'matched' ? 'match' : step.outcome == 'error' ? 'error' : 'muted'
            }
            title={step.error ?? undefined}
          >
            {step.ruleId} · {traceOutcomeLabels[step.outcome]}
          </TraceStep>
        </React.Fragment>
      ))}
      {!replayed.ruleId && (
        <>
          {replayed.trace.length > 0 && <ChainArrow />}
          <TraceStep $tone="match">otherwise</TraceStep>
        </>
      )}
    </Chain>
  );
};

let ResultDetails = ({
  result,
  onOpenRequest,
  onOpenTest
}: {
  result: ReplayResult;
  onOpenRequest: (id: string) => void;
  onOpenTest: (id: string) => void;
}) => {
  let decision = result.replayed?.decision;
  let signals = decision?.signals ? Object.entries(decision.signals) : [];

  return (
    <Details>
      <DetailsGrid>
        {result.replayed && (
          <>
            <DetailLabel>Rules Checked</DetailLabel>
            <TraceChain result={result} />
          </>
        )}

        {signals.length > 0 && (
          <>
            <DetailLabel>Signals</DetailLabel>
            <Chain>
              {signals.map(([name, signal]) => (
                <TraceStep key={name} $tone="muted">
                  {formatSignal(name, signal)}
                </TraceStep>
              ))}
            </Chain>
          </>
        )}

        {decision && (
          <>
            <DetailLabel>Decision</DetailLabel>
            <Text size="2" color={decision.error ? 'red900' : 'gray700'}>
              {decision.error
                ? decision.error.message
                : decision.costUsd > 0
                  ? `${decision.model} · ${formatDurationMs(decision.latencyMs)} · ${formatUsd(decision.costUsd)}`
                  : 'Reused the signals logged with the request'}
            </Text>
          </>
        )}

        {result.error && (
          <>
            <DetailLabel>Error</DetailLabel>
            <Text size="2" color="red900">
              {result.error}
            </Text>
          </>
        )}

        <span />
        <DetailActions>
          <Button
            size="1"
            variant="outline"
            onClick={() => onOpenRequest(result.inferenceLogId)}
          >
            Open Request
          </Button>
          <Button size="1" variant="ghost" onClick={() => onOpenTest(result.inferenceLogId)}>
            Open in Test
          </Button>
        </DetailActions>
      </DetailsGrid>
    </Details>
  );
};

let defaultFilter = (summary: ReplaySummary): ResultFilter =>
  summary.changed ? 'changed' : summary.failed ? 'failed' : 'all';

export let ReplayResultsList = ({
  results,
  summary,
  shifts,
  shiftFilter,
  onClearShift,
  targetColumn,
  onOpenRequest,
  onOpenTest
}: {
  results: ReplayResult[];
  summary: ReplaySummary;
  shifts: RouteShift[];
  shiftFilter: string | null;
  onClearShift: () => void;
  targetColumn: string;
  onOpenRequest: (id: string) => void;
  onOpenTest: (id: string) => void;
}) => {
  let [filter, setFilter] = useState<ResultFilter>(() => defaultFilter(summary));
  let [openId, setOpenId] = useState<string | null>(null);

  let activeShift = shiftFilter ? shifts.find(shift => shift.key == shiftFilter) : null;
  let rows = activeShift
    ? results.filter(result => routeShiftKey(result) == activeShift.key)
    : results.filter(result => filter == 'all' || replayOutcome(result) == filter);

  let filters = [
    { id: 'changed', label: `Would Change ${summary.changed}` },
    ...(summary.failed ? [{ id: 'failed', label: `Failed ${summary.failed}` }] : []),
    { id: 'same', label: `Unchanged ${summary.same}` },
    { id: 'all', label: `All ${summary.total}` }
  ];

  return (
    <Section>
      <SectionHeader>
        {activeShift ? (
          <>
            <Text size="2" color="gray700">
              {pluralize(activeShift.count, 'request')} moving from{' '}
              <Mono>{activeShift.from.ruleId ?? 'otherwise'}</Mono> to{' '}
              <Mono>{activeShift.to.ruleId ?? 'otherwise'}</Mono>
            </Text>
            <Button size="1" variant="ghost" iconLeft={<RiCloseLine />} onClick={onClearShift}>
              Show All Requests
            </Button>
          </>
        ) : (
          <OptionToggle
            size="2"
            ariaLabel="Filter replayed requests"
            itemMinWidth={0}
            items={filters}
            value={filter}
            onChange={value => setFilter(value as ResultFilter)}
          />
        )}
      </SectionHeader>

      <Table>
        <HeaderRow>
          <span>Request</span>
          <span>Routed To</span>
          <span />
          <span>{targetColumn}</span>
          <span />
        </HeaderRow>

        {rows.length ? (
          rows.map(result => {
            let outcome = replayOutcome(result);
            let isOpen = openId == result.inferenceLogId;

            return (
              <RowWrapper key={result.inferenceLogId}>
                <RowButton
                  type="button"
                  $open={isOpen}
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : result.inferenceLogId)}
                >
                  <RequestCell>
                    <Mono>{result.inferenceLogId}</Mono>
                    <Text as="span" size="1" color="gray600">
                      {formatRelativeTime(result.receivedAt)}
                    </Text>
                  </RequestCell>
                  <RouteView route={result.original} />
                  <ArrowIcon />
                  {outcome == 'failed' || !result.replayed ? (
                    <Text as="span" size="2" color="red900">
                      Couldn't route
                    </Text>
                  ) : outcome == 'same' ? (
                    <Text as="span" size="2" color="gray600">
                      Same route
                    </Text>
                  ) : (
                    <RouteView route={result.replayed} compareTo={result.original} />
                  )}
                  {isOpen ? <RiArrowDownSLine /> : <RiArrowRightSLine />}
                </RowButton>

                {isOpen && (
                  <ResultDetails
                    result={result}
                    onOpenRequest={onOpenRequest}
                    onOpenTest={onOpenTest}
                  />
                )}
              </RowWrapper>
            );
          })
        ) : (
          <EmptyFilter>No requests in this group.</EmptyFilter>
        )}
      </Table>
    </Section>
  );
};
