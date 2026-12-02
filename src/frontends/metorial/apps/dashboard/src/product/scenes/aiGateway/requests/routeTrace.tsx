import { useCurrentInstance } from '@metorial/state';
import { Badge, Flex, Text, theme } from '@metorial/ui';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { formatDurationMs, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ProviderLogo, VirtualModelIcon } from '../common/logos';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';
import { Mono, Timeline, TimelineItem, type TimelineTone } from './parts';
import {
  errorStageLabels,
  ruleOutcomes,
  skippedTargetLabels,
  type AiGatewayInferenceLog
} from './summary';
import { describeRoute, useConnectionNames } from './table';

type VirtualModelRoute = NonNullable<AiGatewayInferenceLog['virtualModel']>;

type Decision = NonNullable<VirtualModelRoute['decision']>;

let attemptTones: Record<AiGatewayInferenceLog['attempts'][number]['outcome'], TimelineTone> =
  {
    succeeded: 'green',
    failed: 'red',
    cancelled: 'gray'
  };

let Detail = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  line-height: 1.5;
  color: ${theme.colors.gray700};
`;

let Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  min-width: 0;
`;

let Duration = styled.span`
  margin-left: auto;
  font-size: 12px;
  color: ${theme.colors.gray600};
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
`;

let Signal = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 5px;
  background: ${theme.colors.gray200};
`;

let formatSignal = (value: unknown) => {
  if (value === null || value === undefined) return '—';
  if (typeof value == 'boolean') return value ? 'true' : 'false';
  if (typeof value == 'string' || typeof value == 'number') return String(value);
  return JSON.stringify(value);
};

let reasonText = (route: VirtualModelRoute) => {
  if (route.reason == 'sticky') return 'Reused the model picked earlier in this session.';
  if (route.reason == 'default') return 'No rule matched, so the default route was used.';

  return route.ruleId ? (
    <>
      Rule <Mono>{route.ruleId}</Mono> matched.
    </>
  ) : (
    'A rule matched.'
  );
};

let DecisionDetail = ({ decision }: { decision: Decision }) => {
  let forced = new Set(decision.forced);
  let signals = Object.entries(decision.signals ?? {});

  return (
    <>
      <span>
        Routing model <Mono>{decision.model}</Mono>{' '}
        {decision.cached ? 'reused an earlier decision' : 'decided'} in{' '}
        {formatDurationMs(decision.latencyMs)}
        {decision.costUsd ? `, costing ${formatUsd(decision.costUsd)}` : ''}.
      </span>

      {decision.error ? (
        <Text size="1" color="red700">
          <Mono>{decision.error.code}</Mono> {decision.error.message}
        </Text>
      ) : null}

      {signals.length ? (
        <Row>
          {signals.map(([name, value]) => (
            <Signal key={name}>
              <Mono>
                {name} = {formatSignal(value)}
              </Mono>
              {forced.has(name) ? (
                <Badge size="1" color="purple">
                  Forced
                </Badge>
              ) : null}
            </Signal>
          ))}
        </Row>
      ) : null}
    </>
  );
};

let VirtualModelStep = ({ route }: { route: VirtualModelRoute }) => {
  let links = useGatewayLinks();
  let failedRules = route.trace.filter(step => step.outcome != 'matched');

  return (
    <TimelineItem
      tone="blue"
      title={
        <Flex align="center" gap={8}>
          <VirtualModelIcon size={20} />
          <Link to={links.virtualModelHref(route.id)}>
            <Text as="span" size="2" weight="strong">
              {route.slug}
            </Text>
          </Link>
          <Link to={`${links.virtualModelHref(route.id)}?panel=history`}>
            <Text as="span" size="1" color="gray600">
              v{route.versionNumber}
            </Text>
          </Link>
        </Flex>
      }
    >
      <Detail>
        <span>{reasonText(route)}</span>

        {failedRules.length ? (
          <Row>
            {failedRules.map((step, i) => {
              let outcome = ruleOutcomes[step.outcome] ?? {
                label: step.outcome.replace(/_/g, ' '),
                color: 'gray' as const
              };

              return (
                <Badge key={`${step.ruleId}-${i}`} size="1" color={outcome.color}>
                  {step.ruleId}: {outcome.label}
                </Badge>
              );
            })}
          </Row>
        ) : null}

        {route.trace
          .filter(step => step.error)
          .map((step, i) => (
            <Text key={i} size="1" color="red700">
              <Mono>{step.ruleId}</Mono> {step.error}
            </Text>
          ))}

        {route.decision ? <DecisionDetail decision={route.decision} /> : null}

        {route.targets.length > 1 ? (
          <Row>
            Targets
            {route.targets.map(target => (
              <ModelChip key={target} slug={target} logoSize={16} />
            ))}
          </Row>
        ) : null}

        {route.skippedTargets.map(target => (
          <Row key={target.model}>
            Skipped <ModelChip slug={target.model} logoSize={16} />
            <span>({skippedTargetLabels[target.reason] ?? target.reason})</span>
          </Row>
        ))}
      </Detail>
    </TimelineItem>
  );
};

let AttemptStep = ({
  attempt,
  connectionNames
}: {
  attempt: AiGatewayInferenceLog['attempts'][number];
  connectionNames: ReturnType<typeof useConnectionNames>;
}) => {
  let links = useGatewayLinks();
  let name = describeRoute(attempt, connectionNames);

  return (
    <TimelineItem
      tone={attemptTones[attempt.outcome]}
      title={
        <Flex align="center" gap={8} style={{ minWidth: 0, flex: 1 }}>
          <ProviderLogo
            provider={attempt.connectionOwner == 'platform' ? 'metorial' : attempt.provider}
          />
          {attempt.connectionId && attempt.connectionOwner == 'customer' ? (
            <Link to={links.connectionHref(attempt.connectionId)}>
              <Text as="span" size="2" weight="strong">
                {name}
              </Text>
            </Link>
          ) : (
            <Text as="span" size="2" weight="strong">
              {name}
            </Text>
          )}
          {attempt.vendorModelId ? <Mono>{attempt.vendorModelId}</Mono> : null}
          <Duration>{formatDurationMs(attempt.durationMs)}</Duration>
        </Flex>
      }
    >
      {attempt.outcome != 'succeeded' || attempt.error ? (
        <Detail>
          <Row>
            <GatewayStatusBadge status={attempt.outcome} size="1" />
            {attempt.error ? (
              <Text as="span" size="1" color="red700">
                <Mono>{attempt.error.code}</Mono> {attempt.error.message}
                {attempt.error.httpStatus ? ` · HTTP ${attempt.error.httpStatus}` : ''}
                {attempt.error.stage ? ` · ${errorStageLabels[attempt.error.stage]}` : ''}
              </Text>
            ) : null}
          </Row>
        </Detail>
      ) : null}
    </TimelineItem>
  );
};

let endStep = (log: AiGatewayInferenceLog): { tone: TimelineTone; text: string } => {
  if (log.cache?.hit) return { tone: 'green', text: 'Served from the response cache' };
  if (log.guardrails?.blocked) return { tone: 'orange', text: 'Blocked by a guardrail' };
  if (log.status == 'rejected') return { tone: 'orange', text: 'Rejected by the gateway' };
  return { tone: 'gray', text: 'No provider was tried' };
};

export let RouteTrace = ({ log }: { log: AiGatewayInferenceLog }) => {
  let instance = useCurrentInstance();
  let connectionNames = useConnectionNames(instance.data?.id);
  let end = endStep(log);

  return (
    <Flex direction="column" gap={8}>
      <Timeline>
        {log.virtualModel ? <VirtualModelStep route={log.virtualModel} /> : null}

        {log.attempts.map((attempt, i) => (
          <AttemptStep key={i} attempt={attempt} connectionNames={connectionNames} />
        ))}

        {!log.attempts.length ? (
          <TimelineItem
            tone={end.tone}
            title={
              <Text as="span" size="2" weight="strong">
                {end.text}
              </Text>
            }
          />
        ) : null}
      </Timeline>

      {!log.virtualModel ? (
        <Text size="1" color="gray600">
          Called the model directly, so no virtual model rules ran.
        </Text>
      ) : null}
    </Flex>
  );
};
