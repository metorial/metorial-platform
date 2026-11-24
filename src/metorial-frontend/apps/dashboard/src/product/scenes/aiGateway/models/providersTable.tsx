import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayModelOfferings, useAiGatewayProviders } from '@metorial/state';
import { Badge, Button, Text, theme } from '@metorial/ui';
import { Box, Table } from '@metorial/ui-product';
import { RiAddLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { formatContext, formatPricePerMillion } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ProviderLogo } from '../common/logos';
import {
  isConnectableProvider,
  providerKindLabels,
  type GatewayModel,
  type GatewayOffering,
  type GatewayProvider
} from '../catalog/model';
import { useAddConnection } from '../connections/createDialog';
import { useAllProviderConnections } from '../connections/data';
import {
  getOfferingConnectionStatus,
  type GatewayConnection,
  type OfferingConnectionStatus
} from './offeringStatus';

let statusRank: Record<OfferingConnectionStatus['kind'], number> = {
  connected: 0,
  checking: 1,
  managed: 2,
  invalid: 3,
  disabled: 4,
  not_connected: 5,
  managed_off: 6,
  unsupported: 7
};

let TableEmpty = styled.div`
  padding: 20px;
`;

let ProviderCell = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

let Stacked = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray800};
`;

let Inline = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
`;

let VariantBadges = ({ offering }: { offering: GatewayOffering }) => {
  let { variant } = offering;
  let badges = [
    variant.free && 'Free',
    variant.region && variant.region,
    variant.reasoning && `Reasoning ${variant.reasoning == 'on' ? 'On' : 'Off'}`,
    variant.quantization && variant.quantization.toUpperCase(),
    variant.serving && variant.serving
  ].filter(Boolean) as string[];

  return (
    <>
      {badges.map(badge => (
        <Badge key={badge} color="gray" size="1">
          {badge}
        </Badge>
      ))}
    </>
  );
};

let ConnectionStatusCell = ({
  status,
  provider
}: {
  status: OfferingConnectionStatus<GatewayConnection>;
  provider: GatewayProvider | undefined;
}) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let { organization, project, instance } = useInstanceContext();
  let addConnection = useAddConnection();

  if (status.kind == 'managed') return <Badge color="blue">Managed</Badge>;

  if (status.kind == 'managed_off') {
    return (
      <Inline>
        <Badge color="gray">Disabled</Badge>
        <Link to={Paths.instance.aiGateway.connections(organization, project, instance)}>
          <Text as="span" size="1" color="gray600">
            Turn On
          </Text>
        </Link>
      </Inline>
    );
  }

  if (status.kind == 'unsupported') {
    return (
      <Text size="2" color="gray600">
        Can’t Connect Yet
      </Text>
    );
  }

  if (status.kind == 'not_connected') {
    return (
      <Inline>
        <Text as="span" size="2" color="gray600">
          Not Connected
        </Text>
        {access.canWrite && provider && (
          <Button
            size="1"
            variant="outline"
            iconLeft={<RiAddLine />}
            onClick={() => addConnection(provider)}
          >
            Connect
          </Button>
        )}
      </Inline>
    );
  }

  if (!('connection' in status)) return null;

  let badge = {
    connected: <Badge color="green">Connected</Badge>,
    checking: (
      <Badge color="yellow" loading>
        Checking
      </Badge>
    ),
    invalid: <Badge color="red">Connection Invalid</Badge>,
    disabled: <Badge color="gray">Disabled</Badge>
  }[status.kind];

  return (
    <Inline>
      {badge}
      <Link to={links.connectionHref(status.connection.id)}>
        <Text as="span" size="2">
          {status.connection.name}
        </Text>
      </Link>
      {status.count > 1 && (
        <Text as="span" size="1" color="gray600">
          +{status.count - 1}
        </Text>
      )}
    </Inline>
  );
};

export let ModelProvidersTable = ({ model }: { model: GatewayModel }) => {
  let access = useGatewayAccess();
  let offerings = useAiGatewayModelOfferings(access.instanceId, { modelId: model.id });
  let providers = useAiGatewayProviders(access.instanceId);
  let connections = useAllProviderConnections(access.instanceId);

  return renderWithLoader({ offerings, providers, connections })(
    ({ offerings, providers, connections }) => {
      let metorialEnabled = access.config.data?.settings.metorialModels.enabled ?? true;
      let providersBySlug = new Map(providers.data.items.map(p => [p.slug, p]));

      let rows = offerings.data.items
        .filter(offering => offering.status != 'retired')
        .map(offering => {
          let provider = providersBySlug.get(offering.provider.slug);

          return {
            offering,
            provider,
            status: getOfferingConnectionStatus({
              providerSlug: offering.provider.slug,
              connections: connections.data.items,
              metorialEnabled,
              providerSupported: provider ? isConnectableProvider(provider) : false
            })
          };
        })
        .sort(
          (a, b) =>
            statusRank[a.status.kind] - statusRank[b.status.kind] ||
            (a.offering.pricing?.text?.input ?? Infinity) -
              (b.offering.pricing?.text?.input ?? Infinity)
        );

      return (
        <Box
          title="Providers"
          description="The gateway tries your connections first, by priority, then Metorial."
          noPadding
        >
          {rows.length ? (
            <Table
              headers={[
                'Provider',
                'Model ID',
                'Input / 1M',
                'Output / 1M',
                'Context',
                'ZDR',
                'Status'
              ]}
              data={rows.map(({ offering, provider, status }) => [
                <ProviderCell key="provider">
                  <ProviderLogo provider={provider ?? offering.provider.slug} size={28} />
                  <Stacked>
                    <Text size="2" weight="strong">
                      {provider?.name ?? offering.provider.slug}
                    </Text>
                    {provider && (
                      <Text size="1" color="gray600">
                        {providerKindLabels[provider.kind]}
                      </Text>
                    )}
                  </Stacked>
                </ProviderCell>,
                <Inline key="vendor">
                  <Mono>{offering.vendorModelId}</Mono>
                  <VariantBadges offering={offering} />
                </Inline>,
                formatPricePerMillion(offering.pricing?.text?.input),
                formatPricePerMillion(offering.pricing?.text?.output),
                formatContext(offering.contextWindow ?? model.contextWindow),
                provider?.features.zdr ? (
                  <Badge key="zdr" color="green" size="1">
                    ZDR
                  </Badge>
                ) : (
                  <Text key="zdr" size="2" color="gray500">
                    —
                  </Text>
                ),
                <ConnectionStatusCell key="status" status={status} provider={provider} />
              ])}
            />
          ) : (
            <TableEmpty>
              <Text size="2" color="gray600">
                No provider offers this model right now.
              </Text>
            </TableEmpty>
          )}
        </Box>
      );
    }
  );
};
