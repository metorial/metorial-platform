import { aiGatewayProviderConnectionsLoader } from '@metorial/state';
import { Badge, Flex, RenderDate, Text } from '@metorial/ui';
import { Table } from '@metorial/ui-product';
import { RiArrowRightSLine } from '@remixicon/react';
import React, { useMemo } from 'react';
import styled from 'styled-components';
import { gatewayRecentLimit } from '../common/entityOptions';
import { formatDurationMs, formatTokens, formatUsd } from '../common/format';
import { ProviderLogo } from '../common/logos';
import { ModelChip } from '../common/modelChip';
import { GatewayStatusBadge } from '../common/statusBadge';
import {
  guardrailActionLabels,
  guardrailBadges,
  servedModelSlug,
  type AiGatewayInferenceLogItem
} from './summary';

export type GatewayConnectionNames = Map<string, string>;

let guardrailColors = { block: 'orange', redact: 'purple', flag: 'yellow' } as const;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
`;

let Stack = styled.span`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
`;

let Badges = styled.span`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

export let useConnectionNames = (instanceId: string | null | undefined) => {
  let connections = aiGatewayProviderConnectionsLoader.use(
    instanceId ? { instanceId, limit: gatewayRecentLimit } : null
  );

  return useMemo<GatewayConnectionNames>(
    () => new Map((connections.data?.items ?? []).map(item => [item.id, item.name])),
    [connections.data]
  );
};

export let describeRoute = (
  route: {
    provider: string;
    connectionOwner: 'customer' | 'platform';
    connectionId: string | null;
  },
  connectionNames: GatewayConnectionNames
) => {
  if (route.connectionOwner == 'platform') return 'Metorial';
  if (!route.connectionId) return route.provider;
  return connectionNames.get(route.connectionId) ?? 'Deleted connection';
};

let Muted = ({ children }: { children: React.ReactNode }) => (
  <Text as="span" size="2" color="gray600">
    {children}
  </Text>
);

export let TimeCell = ({ date }: { date: Date }) => (
  <Text as="span" size="2">
    <RenderDate date={date} />
  </Text>
);

export let StatusCell = ({ log }: { log: AiGatewayInferenceLogItem }) => (
  <Stack>
    <GatewayStatusBadge status={log.status} size="1" />
  </Stack>
);

export let RequestModel = ({
  log,
  link = false
}: {
  log: Pick<AiGatewayInferenceLogItem, 'virtualModel' | 'model' | 'requestedModel'>;
  link?: boolean;
}) => (
  <Flex align="center" gap={4}>
    {log.virtualModel ? (
      <>
        <ModelChip
          slug={log.virtualModel.slug}
          virtualModelId={log.virtualModel.id}
          link={link}
        />
        {log.model ? (
          <>
            <RiArrowRightSLine size={16} color="currentColor" style={{ opacity: 0.5 }} />
            <ModelChip slug={log.model.slug} lab={log.model.labSlug} link={link} />
          </>
        ) : null}
      </>
    ) : (
      <ModelChip slug={servedModelSlug(log)} lab={log.model?.labSlug} link={link} />
    )}
  </Flex>
);

export let ModelCell = ({ log }: { log: AiGatewayInferenceLogItem }) => {
  let guardrails = guardrailBadges(log.guardrails);
  let hasBadges = log.attempts.length > 1 || log.cache?.hit || guardrails.length > 0;

  return (
    <Stack>
      <RequestModel log={log} />
      {hasBadges ? (
        <Badges>
          {log.attempts.length > 1 ? (
            <Badge size="1" color="orange">
              {log.attempts.length} attempts
            </Badge>
          ) : null}
          {log.cache?.hit ? (
            <Badge size="1" color="blue">
              Cached
            </Badge>
          ) : null}
          {guardrails.map(action => (
            <Badge key={action} size="1" color={guardrailColors[action]}>
              {guardrailActionLabels[action]}
            </Badge>
          ))}
        </Badges>
      ) : null}
    </Stack>
  );
};

export let ProviderCell = ({
  log,
  connectionNames
}: {
  log: AiGatewayInferenceLogItem;
  connectionNames: GatewayConnectionNames;
}) => {
  let route = log.route ?? log.attempts[log.attempts.length - 1];
  if (!route) return <Muted>—</Muted>;

  return (
    <Flex align="center" gap={8}>
      <ProviderLogo
        provider={route.connectionOwner == 'platform' ? 'metorial' : route.provider}
      />
      <Text as="span" size="2" truncate>
        {describeRoute(route, connectionNames)}
      </Text>
    </Flex>
  );
};

export let TokensCell = ({ log }: { log: AiGatewayInferenceLogItem }) => {
  let usage = log.cache?.hit ? log.cache.servedUsage : log.usage;
  if (!usage) return <Muted>—</Muted>;

  let text = `${formatTokens(usage.input.total)} → ${formatTokens(usage.output.total)}`;
  return log.cache?.hit ? (
    <Muted>{text}</Muted>
  ) : (
    <Text as="span" size="2">
      {text}
    </Text>
  );
};

export let CostCell = ({ log }: { log: AiGatewayInferenceLogItem }) =>
  log.cache?.hit ? (
    <Stack>
      <Text as="span" size="2">
        {formatUsd(0)}
      </Text>
      <Text as="span" size="1" color="gray600">
        saved {formatUsd(log.cache.savedUsd)}
      </Text>
    </Stack>
  ) : (
    <Text as="span" size="2">
      {formatUsd(log.cost.totalUsd)}
    </Text>
  );

export let LatencyCell = ({ log }: { log: AiGatewayInferenceLogItem }) => (
  <Text as="span" size="2">
    {log.timing.timeToFirstTokenMs !== null
      ? `${formatDurationMs(log.timing.timeToFirstTokenMs)} · ${formatDurationMs(log.timing.totalMs)}`
      : formatDurationMs(log.timing.totalMs)}
  </Text>
);

export let ActorCell = ({ log }: { log: AiGatewayInferenceLogItem }) => {
  if (log.consumer) {
    return (
      <Stack>
        <Text as="span" size="2" weight="strong" truncate>
          {log.consumer.name || log.consumer.email}
        </Text>
        {log.consumer.name && log.consumer.email ? (
          <Text as="span" size="1" color="gray600" truncate>
            {log.consumer.email}
          </Text>
        ) : null}
      </Stack>
    );
  }

  if (log.token) {
    return (
      <Text as="span" size="2" weight="strong" truncate>
        {log.token.name}
      </Text>
    );
  }

  return log.source == 'playground' ? (
    <Text as="span" size="2" weight="strong">
      Playground
    </Text>
  ) : (
    <Mono>{log.tokenId.slice(0, 14)}…</Mono>
  );
};

export let TokenCell = ({ log }: { log: AiGatewayInferenceLogItem }) => (
  <Stack>
    {log.token ? (
      <Text as="span" size="2" truncate>
        {log.token.name}
      </Text>
    ) : log.source == 'playground' ? (
      <Text as="span" size="2">
        Playground
      </Text>
    ) : (
      <Mono>{log.tokenId.slice(0, 14)}…</Mono>
    )}
    {log.consumer ? (
      <Text as="span" size="1" color="gray600" truncate>
        {log.consumer.name}
      </Text>
    ) : null}
  </Stack>
);

export let GatewayRequestTable = ({
  logs,
  variant = 'full',
  connectionNames,
  onOpen
}: {
  logs: AiGatewayInferenceLogItem[];
  variant?: 'full' | 'compact';
  connectionNames: GatewayConnectionNames;
  onOpen: (inferenceLogId: string) => void;
}) => {
  if (variant == 'compact') {
    return (
      <Table
        headers={['Time', 'Status', 'Model', 'Provider', 'Latency']}
        data={logs.map(log => ({
          onClick: () => onOpen(log.id),
          data: [
            <TimeCell key="time" date={log.createdAt} />,
            <StatusCell key="status" log={log} />,
            <RequestModel key="model" log={log} />,
            <ProviderCell key="provider" log={log} connectionNames={connectionNames} />,
            <LatencyCell key="latency" log={log} />
          ]
        }))}
      />
    );
  }

  return (
    <Table
      headers={['Time', 'Status', 'Model', 'Provider', 'Tokens', 'Cost', 'Latency', 'Token']}
      data={logs.map(log => ({
        onClick: () => onOpen(log.id),
        data: [
          <TimeCell key="time" date={log.createdAt} />,
          <StatusCell key="status" log={log} />,
          <ModelCell key="model" log={log} />,
          <ProviderCell key="provider" log={log} connectionNames={connectionNames} />,
          <TokensCell key="tokens" log={log} />,
          <CostCell key="cost" log={log} />,
          <LatencyCell key="latency" log={log} />,
          <TokenCell key="token" log={log} />
        ]
      }))}
    />
  );
};
