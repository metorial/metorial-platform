import { useCurrentInstance } from '@metorial/state';
import { Badge, Callout, Datalist, Flex, Text } from '@metorial/ui';
import { Table } from '@metorial/ui-product';
import React from 'react';
import { Link } from 'react-router-dom';
import { formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ProviderLogo } from '../common/logos';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';
import { GatewayCard, GatewayStack } from '../usage/card';
import { InsetPanel, Mono, Muted, Timeline, TimelineItem, type TimelineTone } from './parts';
import {
  errorStageLabels,
  routeReasonLabels,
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

let decisionSources = { customer: 'Your connection', platform: 'Metorial' };

let formatSignal = (value: unknown) => {
  if (value === null || value === undefined) return '—';
  if (typeof value == 'boolean') return value ? 'true' : 'false';
  if (typeof value == 'string' || typeof value == 'number') return String(value);
  return JSON.stringify(value);
};

let DecisionCard = ({ decision }: { decision: Decision }) => {
  let forced = new Set(decision.forced);
  let signals = Object.entries(decision.signals ?? {});

  return (
    <InsetPanel>
      <Text as="span" size="2" weight="strong">
        Routing Model
      </Text>

      {decision.error ? (
        <Callout color="red">
          {decision.error.code}: {decision.error.message}
        </Callout>
      ) : null}

      <Datalist
        items={[
          { label: 'Model', value: <Mono>{decision.model}</Mono> },
          {
            label: 'Billed To',
            value: decision.source ? decisionSources[decision.source] : '—'
          },
          {
            label: 'Cached',
            value: decision.cached ? 'Yes, reused an earlier decision' : 'No'
          },
          { label: 'Latency', value: formatDurationMs(decision.latencyMs) },
          { label: 'Input Tokens', value: formatTokens(decision.inputTokens) },
          { label: 'Cost', value: formatUsd(decision.costUsd) }
        ]}
      />

      {signals.length ? (
        <Table
          headers={['Signal', 'Value']}
          data={signals.map(([name, value]) => [
            <Flex key="name" align="center" gap={6}>
              <Mono>{name}</Mono>
              {forced.has(name) ? (
                <Badge size="1" color="purple">
                  Forced
                </Badge>
              ) : null}
            </Flex>,
            <Mono key="value">{formatSignal(value)}</Mono>
          ])}
        />
      ) : null}
    </InsetPanel>
  );
};

let VirtualModelRouting = ({ route }: { route: VirtualModelRoute }) => {
  let links = useGatewayLinks();

  return (
    <GatewayCard title="Virtual Model">
      <GatewayStack $gap={16}>
        <Datalist
          items={[
            {
              label: 'Virtual Model',
              value: (
                <Link to={links.virtualModelHref(route.id)}>
                  <Mono>{route.slug}</Mono>
                </Link>
              )
            },
            {
              label: 'Version',
              value: (
                <Link to={links.virtualModelHref(route.id, 'versions')}>
                  v{route.versionNumber}
                </Link>
              )
            },
            {
              label: 'Matched Rule',
              value: route.ruleId ? <Mono>{route.ruleId}</Mono> : <Muted>None</Muted>
            },
            { label: 'Reason', value: routeReasonLabels[route.reason] },
            {
              label: 'Targets',
              value: route.targets.length ? (
                <Flex gap={6} wrap="wrap">
                  {route.targets.map(target => (
                    <ModelChip key={target} slug={target} />
                  ))}
                </Flex>
              ) : (
                <Muted>—</Muted>
              )
            }
          ]}
        />

        {route.decision ? <DecisionCard decision={route.decision} /> : null}

        {route.trace.length ? (
          <Flex direction="column" gap={10}>
            <Text as="span" size="2" weight="strong">
              Rule Trace
            </Text>
            <Timeline>
              {route.trace.map((step, i) => {
                let outcome = ruleOutcomes[step.outcome] ?? {
                  label: step.outcome.replace(/_/g, ' '),
                  color: 'gray' as const
                };

                return (
                  <TimelineItem
                    key={`${step.ruleId}-${i}`}
                    tone={outcome.color}
                    title={<Mono>{step.ruleId}</Mono>}
                    meta={
                      <Badge size="1" color={outcome.color}>
                        {outcome.label}
                      </Badge>
                    }
                  >
                    {step.error ? (
                      <Text size="1" color="red700">
                        {step.error}
                      </Text>
                    ) : null}
                  </TimelineItem>
                );
              })}
            </Timeline>
            {route.reason != 'rule' ? (
              <Text size="1" color="gray600">
                {route.reason == 'sticky'
                  ? 'The session reused the model picked earlier, so no rules ran.'
                  : 'No rule matched, so the default route served the request.'}
              </Text>
            ) : null}
          </Flex>
        ) : null}

        {route.skippedTargets.length ? (
          <Flex direction="column" gap={10}>
            <Text as="span" size="2" weight="strong">
              Skipped Targets
            </Text>
            <Table
              headers={['Model', 'Reason']}
              data={route.skippedTargets.map(target => [
                <ModelChip key="model" slug={target.model} />,
                skippedTargetLabels[target.reason] ?? target.reason
              ])}
            />
          </Flex>
        ) : null}
      </GatewayStack>
    </GatewayCard>
  );
};

let noAttemptReason = (log: AiGatewayInferenceLog) => {
  if (log.cache?.hit) return 'Served from the response cache, so no provider was called.';
  if (log.status == 'rejected') return 'Rejected before any provider was called.';
  return 'No provider was tried.';
};

let ProviderAttempts = ({ log }: { log: AiGatewayInferenceLog }) => {
  let instance = useCurrentInstance();
  let connectionNames = useConnectionNames(instance.data?.id);
  let links = useGatewayLinks();

  return (
    <GatewayCard
      title="Provider Attempts"
      description={
        log.attempts.length > 1
          ? `${log.attempts.length} attempts, each falling back to the next provider.`
          : undefined
      }
    >
      {log.attempts.length ? (
        <Timeline>
          {log.attempts.map((attempt, i) => {
            let name = describeRoute(attempt, connectionNames);

            return (
              <TimelineItem
                key={i}
                tone={attemptTones[attempt.outcome]}
                title={
                  <Flex align="center" gap={8}>
                    <ProviderLogo
                      provider={
                        attempt.connectionOwner == 'platform' ? 'metorial' : attempt.provider
                      }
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
                  </Flex>
                }
                meta={
                  <>
                    <GatewayStatusBadge status={attempt.outcome} size="1" />
                    <Text as="span" size="1" color="gray600">
                      {formatDurationMs(attempt.durationMs)}
                    </Text>
                  </>
                }
              >
                {attempt.error ? (
                  <Text size="1" color="red700">
                    <Mono>{attempt.error.code}</Mono> {attempt.error.message}
                    {attempt.error.httpStatus ? ` · HTTP ${attempt.error.httpStatus}` : ''}
                    {attempt.error.stage ? ` · ${errorStageLabels[attempt.error.stage]}` : ''}
                  </Text>
                ) : null}
              </TimelineItem>
            );
          })}
        </Timeline>
      ) : (
        <Muted>{noAttemptReason(log)}</Muted>
      )}
    </GatewayCard>
  );
};

export let RouteTrace = ({ log }: { log: AiGatewayInferenceLog }) => (
  <GatewayStack $gap={16}>
    {log.virtualModel ? (
      <VirtualModelRouting route={log.virtualModel} />
    ) : (
      <Callout color="gray">Called a model directly, so no virtual model rules ran.</Callout>
    )}

    <ProviderAttempts log={log} />
  </GatewayStack>
);
