import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayProviders } from '@metorial/state';
import { Badge, Button, confirm, Switch, Text, theme, Tooltip } from '@metorial/ui';
import { Box, Table } from '@metorial/ui-product';
import { RiAddLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useGatewayAccess } from '../common/access';
import { formatCount, formatUsd } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { MetorialLogoTile, ProviderLogo } from '../common/logos';
import {
  isConnectableProvider,
  metorialProviderSlug,
  type GatewayProvider
} from '../catalog/model';
import { recentDays } from '../catalog/range';
import { sortConnectionsByPriority, type GatewayConnection } from '../models/offeringStatus';
import { useAddConnection } from './createDialog';
import { useAllProviderConnections, useRecentUsageBy, type UsageRow } from './data';
import { ConnectionEnabledSwitch } from './enabledSwitch';
import { ConnectionStatusBadge } from './shared';

let recentLabel = `${recentDays}d`;

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let BoxTitle = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 10px;
`;

let MetorialBody = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
`;

let Stats = styled.div`
  display: flex;
  gap: 24px;
`;

let Stat = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

let Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 10px;
`;

let ProviderCard = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.background};
  min-width: 0;
`;

let CardText = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
`;

let ConnectionName = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray700};
`;

let StatusCell = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  max-width: 260px;
`;

let SectionTitle = styled.h2`
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: ${theme.colors.gray900};
`;

let MetorialCard = ({ stats }: { stats: UsageRow | undefined }) => {
  let access = useGatewayAccess();
  let config = access.config;
  let update = config.useUpdateMutator();
  let enabled = config.data?.settings.metorialModels.enabled ?? false;

  let setEnabled = (value: boolean) => {
    let save = () => update.mutate({ settings: { metorialModels: { enabled: value } } });

    if (value) return save();

    confirm({
      title: 'Stop using models billed via Metorial?',
      description:
        'Models your connections can’t serve stop working, and Metorial no longer acts as a fallback when your connections fail.',
      confirmText: 'Turn Off',
      onConfirm: save
    });
  };

  return (
    <Box
      title={
        <BoxTitle>
          <MetorialLogoTile size={28} />
          Use models billed via Metorial
          <Badge color="blue" size="1">
            Managed
          </Badge>
        </BoxTitle>
      }
      rightActions={
        <Switch
          label="Use models billed via Metorial"
          hideLabel
          checked={
            update.isLoading && update.input
              ? !!update.input.settings?.metorialModels?.enabled
              : enabled
          }
          disabled={!access.canWrite || !config.data || update.isLoading}
          onCheckedChange={setEnabled}
        />
      }
    >
      <MetorialBody>
        <Text size="2" color="gray700">
          Call any model in the catalog without your own keys. Also serves models your
          connections can’t, and acts as a fallback when they fail. Billed on your Metorial
          invoice at list price.
        </Text>

        <Stats>
          <Stat>
            <Text size="1" color="gray600">
              Requests · {recentLabel}
            </Text>
            <Text size="3" weight="strong">
              {formatCount(stats?.requests ?? 0)}
            </Text>
          </Stat>
          <Stat>
            <Text size="1" color="gray600">
              Spend · {recentLabel}
            </Text>
            <Text size="3" weight="strong">
              {formatUsd(stats?.costUsd ?? 0)}
            </Text>
          </Stat>
        </Stats>
      </MetorialBody>
      <update.RenderError />
    </Box>
  );
};

let ConnectionStatus = ({ connection }: { connection: GatewayConnection }) => (
  <StatusCell>
    <ConnectionStatusBadge connection={connection} />
    {connection.status == 'invalid' && connection.lastCheck?.message && (
      <Text size="1" color="red700" truncate>
        {connection.lastCheck.message}
      </Text>
    )}
  </StatusCell>
);

let ProviderGroup = ({
  provider,
  connections,
  stats
}: {
  provider: Pick<GatewayProvider, 'slug' | 'name' | 'logo'>;
  connections: GatewayConnection[];
  stats: Map<string, UsageRow>;
}) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let addConnection = useAddConnection();
  let sorted = sortConnectionsByPriority(connections);

  return (
    <Box
      title={
        <BoxTitle>
          <ProviderLogo provider={provider} size={28} />
          {provider.name}
          <Text as="span" size="1" color="gray600">
            {connections.length} {connections.length == 1 ? 'connection' : 'connections'}
          </Text>
        </BoxTitle>
      }
      description={
        connections.length > 1
          ? 'Keys are tried by priority, then round-robin on ties.'
          : undefined
      }
      rightActions={
        access.canWrite ? (
          <Button
            size="1"
            variant="outline"
            iconLeft={<RiAddLine />}
            onClick={() => addConnection(provider)}
          >
            Add Key
          </Button>
        ) : undefined
      }
      noPadding
    >
      <Table
        headers={[
          'Connection',
          'Status',
          'Key',
          'Priority',
          'Models',
          `Requests · ${recentLabel}`,
          `Spend · ${recentLabel}`,
          'Last Checked',
          'Enabled'
        ]}
        data={sorted.map(connection => {
          let usage = stats.get(connection.id);

          return {
            href: links.connectionHref(connection.id),
            data: [
              <ConnectionName key="name">
                <Text size="2" weight="strong">
                  {connection.name}
                </Text>
                {connection.features.zdr && (
                  <span>
                    <Badge color="green" size="1">
                      ZDR
                    </Badge>
                  </span>
                )}
              </ConnectionName>,
              <ConnectionStatus key="status" connection={connection} />,
              <Mono key="key">{connection.credentialHint ?? '—'}</Mono>,
              connection.priority,
              formatCount(connection.modelCount),
              formatCount(usage?.requests ?? 0),
              formatUsd(usage?.costUsd ?? 0),
              connection.lastCheck ? (
                <Tooltip
                  key="checked"
                  content={connection.lastCheck.checkedAt.toLocaleString()}
                >
                  <span>{formatRelativeTime(connection.lastCheck.checkedAt)}</span>
                </Tooltip>
              ) : (
                'Never'
              ),
              access.instanceId ? (
                <ConnectionEnabledSwitch
                  key="enabled"
                  instanceId={access.instanceId}
                  connection={connection}
                  disabled={!access.canWrite}
                />
              ) : null
            ]
          };
        })}
      />
    </Box>
  );
};

let UnconnectedProviders = ({ providers }: { providers: GatewayProvider[] }) => {
  let access = useGatewayAccess();
  let addConnection = useAddConnection();

  if (!providers.length) return null;

  return (
    <div>
      <SectionTitle>Connect a Provider</SectionTitle>
      <Grid>
        {providers.map(provider => (
          <ProviderCard key={provider.id}>
            <ProviderLogo provider={provider} size={28} />
            <CardText>
              <Text size="2" weight="strong" truncate>
                {provider.name}
              </Text>
              <Text size="1" color="gray600">
                {provider.modelCount} {provider.modelCount == 1 ? 'model' : 'models'}
                {provider.features.zdr ? ' · ZDR' : ''}
              </Text>
            </CardText>
            {access.canWrite && (
              <Button size="1" variant="outline" onClick={() => addConnection(provider)}>
                Connect
              </Button>
            )}
          </ProviderCard>
        ))}
      </Grid>
    </div>
  );
};

export let ProviderConnectionsOverview = () => {
  let access = useGatewayAccess();
  let connections = useAllProviderConnections(access.instanceId);
  let providers = useAiGatewayProviders(access.instanceId);
  let usage = useRecentUsageBy(access.instanceId, 'provider_connection');

  return renderWithLoader({ connections, providers })(({ connections, providers }) => {
    let byProvider = new Map<string, GatewayConnection[]>();
    for (let connection of connections.data.items) {
      let list = byProvider.get(connection.provider.slug) ?? [];
      list.push(connection);
      byProvider.set(connection.provider.slug, list);
    }

    let providerInfo = new Map(
      providers.data.items.map(provider => [provider.slug, provider])
    );

    let connected = [...byProvider.entries()]
      .map(([slug, list]) => ({
        provider: providerInfo.get(slug) ?? {
          slug,
          name: list[0]!.provider.name,
          logo: null
        },
        connections: list
      }))
      .sort((a, b) => a.provider.name.localeCompare(b.provider.name));

    let unconnected = providers.data.items
      .filter(provider => isConnectableProvider(provider) && !byProvider.has(provider.slug))
      .sort((a, b) => a.name.localeCompare(b.name));

    return (
      <Stack>
        <MetorialCard stats={usage.rows.get(metorialProviderSlug)} />

        {connected.map(group => (
          <ProviderGroup
            key={group.provider.slug}
            provider={group.provider}
            connections={group.connections}
            stats={usage.rows}
          />
        ))}

        <UnconnectedProviders providers={unconnected} />
      </Stack>
    );
  });
};
