import { Badge, theme } from '@metorial/ui';
import {
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiCheckLine,
  RiCloseLine,
  RiErrorWarningLine,
  RiGitMergeLine,
  RiSparkling2Line,
  RiSubtractLine
} from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { ModelChip } from '../common/modelChip';
import type { DefinitionInput } from '../virtualModels/definition';
import {
  describeSignalValue,
  findRouteTarget,
  signalConfidence,
  skippedModelLabels,
  traceOutcomeLabels,
  type VirtualModelTestResult
} from './vmTestHelpers';

let Card = styled.div`
  width: min(100%, 560px);
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
  overflow: hidden;
`;

let Head = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray100};
  }
`;

let Row = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  color: ${theme.colors.gray650};

  & > svg {
    flex-shrink: 0;
    width: 15px;
    height: 15px;
  }
`;

let Muted = styled.span`
  font-size: 12px;
  color: ${theme.colors.gray600};
  white-space: nowrap;
`;

let Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 10px 12px 12px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let Decision = styled.div`
  padding: 10px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  font-size: 13px;
`;

let DecisionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 500;
  color: ${theme.colors.gray900};

  span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

let SignalRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 6px;
  color: ${theme.colors.gray800};
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
`;

let Timeline = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

let TimelineItem = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  color: ${theme.colors.gray800};
`;

let dotColors = {
  ok: { background: theme.colors.green300, color: theme.colors.green900 },
  fail: { background: theme.colors.red300, color: theme.colors.red900 },
  skip: { background: theme.colors.gray300, color: theme.colors.gray600 }
};

let Dot = styled.span<{ $state: keyof typeof dotColors }>`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  border-radius: 50%;
  background: ${p => dotColors[p.$state].background};
  color: ${p => dotColors[p.$state].color};

  svg {
    width: 12px;
    height: 12px;
  }
`;

let Condition = styled.div`
  margin-top: 2px;
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 11.5px;
  color: ${theme.colors.gray600};
  overflow-wrap: anywhere;
`;

let Footer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 12px;
  color: ${theme.colors.gray600};
`;

let reasonBadge = (route: NonNullable<VirtualModelTestResult['route']>) => {
  if (route.reason == 'sticky')
    return (
      <Badge size="1" color="gray">
        Sticky
      </Badge>
    );
  if (route.ruleId) {
    return (
      <Badge size="1" color="green">
        Rule: {route.ruleId}
      </Badge>
    );
  }
  return (
    <Badge size="1" color="gray">
      Otherwise
    </Badge>
  );
};

export let TestRouteCard = ({
  result,
  definition,
  versionLabel,
  defaultOpen
}: {
  result: VirtualModelTestResult;
  definition: DefinitionInput | null;
  versionLabel: string;
  defaultOpen?: boolean;
}) => {
  let [open, setOpen] = useState(!!defaultOpen);
  let route = result.route;

  if (!route) {
    return (
      <Card>
        <Head type="button" disabled>
          <Row>
            <RiGitMergeLine />
            No route was evaluated for this request.
          </Row>
        </Head>
      </Card>
    );
  }

  let target = findRouteTarget(definition, route.reason == 'sticky' ? null : route.ruleId);
  let isSplit = route.reason != 'sticky' && (target?.models.length ?? 0) > 1;
  let decision = route.decision;
  let rules = new Map(definition?.rules.map(rule => [rule.id, rule]) ?? []);
  let evaluated = new Set(route.trace.map(entry => entry.ruleId));
  let overrides = Object.entries(result.overrides ?? {}).filter(([, value]) => value !== null);

  return (
    <Card>
      <Head type="button" onClick={() => setOpen(value => !value)} aria-expanded={open}>
        <Row>
          <RiGitMergeLine />
          <span>Routed to</span>
          {route.models[0] ? (
            <ModelChip slug={route.models[0]} link={false} />
          ) : (
            <span>no available model</span>
          )}
          {reasonBadge(route)}
          {isSplit && <Muted>weighted split</Muted>}
        </Row>

        <Row>
          {decision && <Muted>{formatUsd(decision.costUsd)}</Muted>}
          <Muted>{versionLabel}</Muted>
          {open ? <RiArrowUpSLine /> : <RiArrowDownSLine />}
        </Row>
      </Head>

      {open && (
        <Body>
          {decision && (
            <Decision>
              <DecisionHead>
                <span>
                  <RiSparkling2Line />
                  {decision.model}
                </span>
                <Muted>
                  {formatDurationMs(decision.latencyMs)} · {formatUsd(decision.costUsd)}
                  {decision.cached ? ' · cached' : ''}
                </Muted>
              </DecisionHead>

              {decision.error && (
                <SignalRow>
                  <Muted>
                    Decision failed: {decision.error.message} ({decision.error.code})
                  </Muted>
                </SignalRow>
              )}

              {Object.entries(decision.signals ?? {}).map(([name, value]) => (
                <SignalRow key={name}>
                  <Mono>signals.{name}</Mono>
                  <span>
                    ={' '}
                    <strong>{describeSignalValue(value, definition?.signals?.[name])}</strong>
                  </span>
                  <Muted>
                    {decision.forced.includes(name)
                      ? 'forced'
                      : `confidence ${signalConfidence(value).toFixed(2)}`}
                  </Muted>
                </SignalRow>
              ))}
            </Decision>
          )}

          <Timeline>
            {route.reason == 'sticky' && (
              <TimelineItem>
                <Dot $state="ok">
                  <RiCheckLine />
                </Dot>
                <div>Reused the model from this session's earlier requests.</div>
              </TimelineItem>
            )}

            {route.trace.map(entry => {
              let state: keyof typeof dotColors =
                entry.outcome == 'matched'
                  ? 'ok'
                  : entry.outcome == 'not_matched'
                    ? 'skip'
                    : 'fail';

              return (
                <TimelineItem key={entry.ruleId}>
                  <Dot $state={state}>
                    {state == 'ok' ? (
                      <RiCheckLine />
                    ) : state == 'fail' ? (
                      <RiErrorWarningLine />
                    ) : (
                      <RiCloseLine />
                    )}
                  </Dot>
                  <div>
                    <Mono>{entry.ruleId}</Mono>{' '}
                    <Muted>
                      · {traceOutcomeLabels[entry.outcome]}
                      {entry.error ? `: ${entry.error}` : ''}
                    </Muted>
                    {rules.get(entry.ruleId)?.when && (
                      <Condition>{rules.get(entry.ruleId)?.when}</Condition>
                    )}
                  </div>
                </TimelineItem>
              );
            })}

            {definition?.rules
              .filter(rule => !evaluated.has(rule.id))
              .map(rule => (
                <TimelineItem key={rule.id}>
                  <Dot $state="skip">
                    <RiSubtractLine />
                  </Dot>
                  <div>
                    <Mono>{rule.id}</Mono> <Muted>· not evaluated</Muted>
                  </div>
                </TimelineItem>
              ))}

            {route.reason != 'sticky' && (
              <TimelineItem>
                <Dot $state={route.ruleId ? 'skip' : 'ok'}>
                  {route.ruleId ? <RiSubtractLine /> : <RiCheckLine />}
                </Dot>
                <div>Otherwise · {route.ruleId ? 'not needed' : 'default models used'}</div>
              </TimelineItem>
            )}
          </Timeline>

          {route.skippedModels.length > 0 && (
            <Footer>
              {route.skippedModels.map(skipped => (
                <span key={skipped.model}>
                  Skipped <Mono>{skipped.model}</Mono>: {skippedModelLabels[skipped.reason]}
                </span>
              ))}
            </Footer>
          )}

          <Footer>
            <span>{formatTokens(result.request.inputTokens)} input tokens</span>
            <span>Routing only, model not called</span>
            {overrides.map(([key, value]) => (
              <span key={key}>
                {key} = {String(value)}
              </span>
            ))}
          </Footer>
        </Body>
      )}
    </Card>
  );
};
