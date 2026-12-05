import type { DashboardInstanceAiGatewayConfigGetOutput } from '@metorial/dashboard-sdk';
import { EmptyState } from '@metorial/empty-state';
import { Paths } from '@metorial/frontend-config';
import {
  aiGatewayLimitsLoader,
  aiGatewayProviderConnectionsLoader,
  aiGatewayTokensLoader,
  aiGatewayVirtualModelsLoader,
  useAiGatewayConfig
} from '@metorial/state';
import {
  Badge,
  Button,
  Flex,
  Progress,
  Spacer,
  Spinner,
  Switch,
  Text,
  theme
} from '@metorial/ui';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { ChecklistStep } from '../../agentTracking/checklist';
import { GatewayCodeTabs, GatewayRouteList, showGatewayQuickstart } from '../common/codeTabs';
import { EndpointCopy } from '../common/endpointCopy';
import { gatewayRecentLimit } from '../common/entityOptions';
import { createTokenHref } from '../common/links';
import { GatewayCard, GatewayGrid, GatewayStack } from '../usage/card';

type Config = DashboardInstanceAiGatewayConfigGetOutput;

type StepState = 'done' | 'current' | 'pending';

let Label = styled.span`
  display: block;
  margin-bottom: 6px;
  color: ${theme.colors.gray600};
  font-size: 12px;
  font-weight: 500;
`;

let RouteSteps = styled.ol`
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
`;

let RouteStep = styled.li`
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: start;
`;

let RouteNumber = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid ${theme.colors.gray400};
  color: ${theme.colors.gray700};
  font-size: 12px;
  font-weight: 600;
`;

let LinkButton = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Link to={to}>
    <Button as="span" size="1" variant="outline">
      {children}
    </Button>
  </Link>
);

let MetorialModelsSwitch = ({
  instanceId,
  enabled,
  canWrite
}: {
  instanceId: string;
  enabled: boolean;
  canWrite: boolean;
}) => {
  let config = useAiGatewayConfig(instanceId);
  let update = config.useUpdateMutator();

  return (
    <Switch
      label="Use models billed via Metorial"
      description="Call any catalog model without your own provider keys. Usage is billed by Metorial."
      checked={enabled}
      disabled={!canWrite || update.isLoading}
      onCheckedChange={checked =>
        update.mutate({ settings: { metorialModels: { enabled: checked } } })
      }
    />
  );
};

let stepStates = (done: boolean[], required: number) => {
  let current = done.findIndex((value, i) => i < required && !value);

  return done.map<StepState>((value, i) =>
    value ? 'done' : i == current ? 'current' : 'pending'
  );
};

let GetStarted = ({
  instanceId,
  config,
  canWrite
}: {
  instanceId: string;
  config: Config;
  canWrite: boolean;
}) => {
  let ctx = useInstanceContext();
  let params = [ctx.organization, ctx.project, ctx.instance] as const;

  let connections = aiGatewayProviderConnectionsLoader.use({
    instanceId,
    limit: gatewayRecentLimit
  });
  let tokens = aiGatewayTokensLoader.use({ instanceId, limit: 1, status: 'active' });
  let virtualModels = aiGatewayVirtualModelsLoader.use({ instanceId, limit: 1 });
  let limits = aiGatewayLimitsLoader.use({ instanceId, limit: 1 });

  let metorialEnabled = config.settings.metorialModels.enabled;
  let hasConnection = (connections.data?.items ?? []).some(
    item => !item.deletedAt && item.status != 'disabled'
  );

  let done = [
    hasConnection || metorialEnabled,
    !!tokens.data?.items.length,
    false,
    !!virtualModels.data?.items.length,
    !!limits.data?.items.length
  ];
  let states = stepStates(done, 3);
  let completed = done.filter(Boolean).length;

  return (
    <GatewayCard
      title="Get Started"
      description="Send your first request in a few minutes."
      actions={
        <Flex align="center" gap={10}>
          <Text as="span" size="1" weight="medium" color="gray600">
            {completed} of {done.length} done
          </Text>
          <Progress
            value={completed}
            max={done.length}
            aria-label="Setup progress"
            style={{ width: 90 }}
          />
        </Flex>
      }
    >
      <ChecklistStep
        number={1}
        state={states[0]}
        title="Choose who serves requests"
        description="Connect your own provider keys, use models billed via Metorial, or both."
        action={
          canWrite ? (
            <LinkButton to={Paths.instance.aiGateway.connections(...params)}>
              Connect a Provider
            </LinkButton>
          ) : undefined
        }
      >
        <MetorialModelsSwitch
          instanceId={instanceId}
          enabled={metorialEnabled}
          canWrite={canWrite}
        />
      </ChecklistStep>

      <ChecklistStep
        number={2}
        state={states[1]}
        title="Create a gateway token"
        description="Apps authenticate to the gateway with a token, used as the API key in any SDK."
        action={
          canWrite && !done[1] ? (
            <LinkButton to={createTokenHref(ctx)}>Create Token</LinkButton>
          ) : undefined
        }
      />

      <ChecklistStep
        number={3}
        state={states[2]}
        title="Send your first request"
        description="Point an OpenAI or Anthropic SDK at the gateway. This page updates when the request arrives."
      >
        {states[2] == 'current' ? (
          <>
            <GatewayCodeTabs inferenceUrl={config.inferenceUrl} />
            <Spacer height={10} />
            <Flex align="center" gap={8}>
              <Spinner size={12} />
              <Text as="span" size="1" color="gray600">
                Waiting for the first request…
              </Text>
            </Flex>
          </>
        ) : null}
      </ChecklistStep>

      <ChecklistStep
        number={4}
        state={states[3]}
        title="Route with a virtual model (optional)"
        description="Pick a model per request with rules, fallbacks and a routing model."
        action={
          <LinkButton to={Paths.instance.aiGateway.virtualModels(...params)}>
            Browse Templates
          </LinkButton>
        }
      />

      <ChecklistStep
        number={5}
        state={states[4]}
        title="Set spend and rate limits (optional)"
        description="Cap requests, tokens or spend for the instance and for each consumer."
        action={
          <LinkButton to={Paths.instance.aiGateway.limits(...params)}>Set Limits</LinkButton>
        }
      />
    </GatewayCard>
  );
};

let HowItRoutes = ({
  config,
  connectionCount
}: {
  config: Config;
  connectionCount: number;
}) => (
  <GatewayCard title="How the Gateway Routes">
    <RouteSteps>
      <RouteStep>
        <RouteNumber>1</RouteNumber>
        <Flex direction="column" gap={2}>
          <Text as="span" size="2" weight="strong">
            Virtual model rules
          </Text>
          <Text as="span" size="1" color="gray600">
            Requests to a virtual model pick their model from its rules first.
          </Text>
        </Flex>
      </RouteStep>

      <RouteStep>
        <RouteNumber>2</RouteNumber>
        <Flex direction="column" gap={2}>
          <Text as="span" size="2" weight="strong">
            Your connections, by priority
          </Text>
          <Text as="span" size="1" color="gray600">
            The highest-priority connection that serves the model handles the request.
          </Text>
        </Flex>
        <Badge size="1" color={connectionCount ? 'blue' : 'gray'}>
          {connectionCount ? `${connectionCount} Connected` : 'None'}
        </Badge>
      </RouteStep>

      <RouteStep>
        <RouteNumber>3</RouteNumber>
        <Flex direction="column" gap={2}>
          <Text as="span" size="2" weight="strong">
            Metorial
          </Text>
          <Text as="span" size="1" color="gray600">
            Models no connection serves fall back to Metorial, billed by Metorial.
          </Text>
        </Flex>
        <Badge size="1" color={config.settings.metorialModels.enabled ? 'green' : 'gray'}>
          {config.settings.metorialModels.enabled ? 'Enabled' : 'Off'}
        </Badge>
      </RouteStep>
    </RouteSteps>
  </GatewayCard>
);

let Endpoint = ({ config }: { config: Config }) => (
  <GatewayCard title="Endpoint" description="Use a gateway token as the API key.">
    <Label>OpenAI SDKs</Label>
    <EndpointCopy inferenceUrl={config.inferenceUrl} fullWidth />

    {config.inferenceUrl ? (
      <>
        <Spacer height={12} />
        <Label>Anthropic SDKs</Label>
        <EndpointCopy inferenceUrl={config.inferenceUrl} kind="anthropic" fullWidth />
        <Spacer height={16} />
        <GatewayRouteList />
      </>
    ) : null}
  </GatewayCard>
);

export let OverviewSetup = ({
  instanceId,
  config,
  canWrite
}: {
  instanceId: string;
  config: Config;
  canWrite: boolean;
}) => {
  let connections = aiGatewayProviderConnectionsLoader.use({
    instanceId,
    limit: gatewayRecentLimit
  });
  let connectionCount = (connections.data?.items ?? []).filter(
    item => !item.deletedAt && item.status != 'disabled'
  ).length;

  return (
    <GatewayStack>
      <EmptyState
        extra="AI Gateway"
        title="One Endpoint for Every Model"
        description="Call any model through OpenAI- and Anthropic-compatible APIs, with your own provider keys or Metorial's, and see the cost and latency of every request."
        action={{
          label: 'Connect to the Gateway',
          onClick: () => showGatewayQuickstart({ inferenceUrl: config.inferenceUrl })
        }}
      />

      <GatewayGrid $columns="minmax(0, 2fr) minmax(0, 1fr)">
        <GetStarted instanceId={instanceId} config={config} canWrite={canWrite} />

        <GatewayStack $gap={16}>
          <Endpoint config={config} />
          <HowItRoutes config={config} connectionCount={connectionCount} />
        </GatewayStack>
      </GatewayGrid>
    </GatewayStack>
  );
};
