import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayProviders } from '@metorial/state';
import { Badge, Button, confirm, Switch, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import styled from 'styled-components';
import {
  isConnectableProvider,
  metorialProviderSlug,
  type GatewayProvider
} from '../catalog/model';
import { recentDays } from '../catalog/range';
import { useGatewayAccess } from '../common/access';
import { formatCount, formatUsd } from '../common/format';
import { MetorialLogoTile, ProviderLogo } from '../common/logos';
import { sortConnectionsByPriority, type GatewayConnection } from '../models/offeringStatus';
import { useAllProviderConnections, useRecentUsageBy, type UsageRow } from './data';
import { showProviderKeyPanel } from './providerKeyPanel';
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

let List = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.background};
  overflow: hidden;
`;

let Row = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 22px;
  cursor: pointer;

  &:not(:last-child) {
    border-bottom: 1px solid ${theme.colors.gray300};
  }

  &:hover {
    background: ${theme.colors.gray100};
  }
`;

let RowName = styled.div`
  flex: 1;
  min-width: 0;
`;

let RowMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray700};
`;

export let useMetorialModelsToggle = () => {
  let access = useGatewayAccess();
  let config = access.config;
  let update = config.useUpdateMutator();
  let saved = config.data?.settings.metorialModels.enabled ?? false;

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

  return {
    update,
    setEnabled,
    enabled:
      update.isLoading && update.input
        ? !!update.input.settings?.metorialModels?.enabled
        : saved,
    disabled: !access.canWrite || !config.data || update.isLoading
  };
};

let MetorialCard = ({ stats }: { stats: UsageRow | undefined }) => {
  let { update, enabled, setEnabled, disabled } = useMetorialModelsToggle();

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
          checked={enabled}
          disabled={disabled}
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

let ProviderRow = ({
  provider,
  connections
}: {
  provider: Pick<GatewayProvider, 'slug' | 'name' | 'logoUrl'>;
  connections: GatewayConnection[];
}) => {
  let access = useGatewayAccess();
  let sorted = sortConnectionsByPriority(connections);
  let connected = sorted.length > 0;

  let open = () => {
    if (!access.instanceId) return;
    showProviderKeyPanel({ instanceId: access.instanceId, provider });
  };

  return (
    <Row onClick={open}>
      <ProviderLogo provider={provider} size={28} />
      <RowName>
        <Text size="2" weight="strong" truncate>
          {provider.name}
        </Text>
      </RowName>

      {connected && (
        <RowMeta>
          {sorted.length > 1 && (
            <Text size="1" color="gray600">
              {sorted.length} keys
            </Text>
          )}
          <Mono>{sorted[0]!.credentialHint ?? ''}</Mono>
          <ConnectionStatusBadge connection={sorted[0]!} />
        </RowMeta>
      )}

      <Button
        size="2"
        variant="outline"
        onClick={event => {
          event.stopPropagation();
          open();
        }}
      >
        {connected ? (access.canWrite ? 'Edit' : 'View') : 'Add Key'}
      </Button>
    </Row>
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

    let rows = new Map<string, Pick<GatewayProvider, 'slug' | 'name' | 'logoUrl'>>();
    for (let provider of providers.data.items) {
      if (isConnectableProvider(provider) || byProvider.has(provider.slug)) {
        rows.set(provider.slug, provider);
      }
    }
    for (let [slug, list] of byProvider) {
      if (!rows.has(slug)) {
        rows.set(
          slug,
          providerInfo.get(slug) ?? { slug, name: list[0]!.provider.name, logoUrl: null }
        );
      }
    }

    let sortedRows = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));

    return (
      <Stack>
        <MetorialCard stats={usage.rows.get(metorialProviderSlug)} />

        <List>
          {sortedRows.map(provider => (
            <ProviderRow
              key={provider.slug}
              provider={provider}
              connections={byProvider.get(provider.slug) ?? []}
            />
          ))}
        </List>
      </Stack>
    );
  });
};
