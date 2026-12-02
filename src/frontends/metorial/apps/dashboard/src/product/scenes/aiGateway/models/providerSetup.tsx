import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayModelOfferings, useAiGatewayProviders } from '@metorial/state';
import { Badge, Button, Switch, Text, theme } from '@metorial/ui';
import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { formatPricePerMillion } from '../common/format';
import { MetorialLogoTile, ProviderLogo } from '../common/logos';
import {
  isConnectableProvider,
  metorialProviderSlug,
  providerKindLabels,
  type GatewayModel,
  type GatewayOffering,
  type GatewayProvider
} from '../catalog/model';
import { useAllProviderConnections } from '../connections/data';
import { useMetorialModelsToggle } from '../connections/list';
import { showProviderKeyPanel } from '../connections/providerKeyPanel';
import { ConnectionStatusBadge } from '../connections/shared';
import { GatewayCard, GatewayCardEmpty } from '../usage/card';
import { getOfferingConnectionStatus, type GatewayConnection } from './offeringStatus';

export type ModelProviderOption = {
  slug: string;
  name: string;
  provider: GatewayProvider | undefined;
  offering: GatewayOffering;
};

let List = styled.div`
  display: flex;
  flex-direction: column;
`;

let Row = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 16px;

  &:not(:last-child) {
    border-bottom: 1px solid ${theme.colors.gray300};
  }
`;

let RowName = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
`;

let RowMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
`;

let inputPrice = (offering: GatewayOffering) => offering.pricing?.text?.input ?? Infinity;

export let formatOfferingPrice = (offering: GatewayOffering) =>
  `${formatPricePerMillion(offering.pricing?.text?.input)} / ${formatPricePerMillion(offering.pricing?.text?.output)}`;

export let getModelProviderOptions = (
  offerings: GatewayOffering[],
  providers: GatewayProvider[]
): ModelProviderOption[] => {
  let providersBySlug = new Map(providers.map(provider => [provider.slug, provider]));
  let cheapest = new Map<string, GatewayOffering>();

  for (let offering of offerings) {
    if (offering.status == 'retired' || offering.provider.slug == metorialProviderSlug)
      continue;

    let current = cheapest.get(offering.provider.slug);
    if (!current || inputPrice(offering) < inputPrice(current)) {
      cheapest.set(offering.provider.slug, offering);
    }
  }

  return [...cheapest.values()]
    .map(offering => {
      let provider = providersBySlug.get(offering.provider.slug);
      return {
        slug: offering.provider.slug,
        name: provider?.name ?? offering.provider.slug,
        provider,
        offering
      };
    })
    .sort((a, b) => inputPrice(a.offering) - inputPrice(b.offering));
};

export let openProviderKeyPanel = (
  instanceId: string | undefined,
  option: Pick<ModelProviderOption, 'slug' | 'name' | 'provider'>
) => {
  if (!instanceId) return;

  showProviderKeyPanel({
    instanceId,
    provider: option.provider ?? { slug: option.slug, name: option.name, logoUrl: null }
  });
};

let MetorialRow = () => {
  let toggle = useMetorialModelsToggle();

  return (
    <Row>
      <MetorialLogoTile size={28} />
      <RowName>
        <Text size="2" weight="strong">
          Billed by Metorial
        </Text>
        <Text size="1" color="gray600">
          {toggle.enabled
            ? 'No key needed · billed on your Metorial invoice'
            : 'No key needed · turned off for this gateway'}
        </Text>
      </RowName>
      <RowMeta>
        <Switch
          label="Use models billed via Metorial"
          hideLabel
          checked={toggle.enabled}
          disabled={toggle.disabled}
          onCheckedChange={toggle.setEnabled}
        />
      </RowMeta>
      <toggle.update.RenderError />
    </Row>
  );
};

let ProviderRow = ({
  option,
  connections
}: {
  option: ModelProviderOption;
  connections: GatewayConnection[];
}) => {
  let access = useGatewayAccess();
  let connectable = option.provider ? isConnectableProvider(option.provider) : false;
  let status = getOfferingConnectionStatus({
    providerSlug: option.slug,
    connections,
    metorialEnabled: false,
    providerSupported: connectable
  });

  let action =
    status.kind == 'unsupported' ? (
      <Text size="1" color="gray600">
        Can’t Connect Yet
      </Text>
    ) : status.kind == 'not_connected' && !access.canWrite ? (
      <Text size="1" color="gray600">
        Not Connected
      </Text>
    ) : (
      <Button
        size="2"
        variant="outline"
        onClick={() => openProviderKeyPanel(access.instanceId, option)}
      >
        {status.kind == 'not_connected' ? 'Add Key' : access.canWrite ? 'Edit Key' : 'View'}
      </Button>
    );

  return (
    <Row>
      <ProviderLogo provider={option.provider ?? option.slug} size={28} />
      <RowName>
        <Text size="2" weight="strong">
          {option.name}
        </Text>
        {option.provider && (
          <Text size="1" color="gray600">
            {providerKindLabels[option.provider.kind]}
          </Text>
        )}
      </RowName>
      <RowMeta>
        {'connection' in status && <ConnectionStatusBadge connection={status.connection} />}
        <Text size="1" color="gray700">
          {formatOfferingPrice(option.offering)}
        </Text>
        {option.provider?.features.zdr && (
          <Badge color="green" size="1">
            ZDR
          </Badge>
        )}
        {action}
      </RowMeta>
    </Row>
  );
};

export let ModelProviderSetup = ({ model }: { model: GatewayModel }) => {
  let access = useGatewayAccess();
  let offerings = useAiGatewayModelOfferings(access.instanceId, { modelId: model.id });
  let providers = useAiGatewayProviders(access.instanceId);
  let connections = useAllProviderConnections(access.instanceId);

  // Kept visible after switching it on, so the row doesn't vanish if Metorial can't serve
  // this model either.
  let metorialEnabled = access.config.data?.settings.metorialModels.enabled;
  let [showMetorial, setShowMetorial] = useState(false);
  useEffect(() => {
    if (metorialEnabled === false) setShowMetorial(true);
  }, [metorialEnabled]);

  let options = offerings.data
    ? getModelProviderOptions(offerings.data.items, providers.data?.items ?? [])
    : null;
  let hasRows = !options || options.length > 0 || showMetorial;

  return (
    <GatewayCard
      title="Choose Who Serves This Model"
      description={
        hasRows
          ? 'Add your key for a provider that offers it. Usage shows up here after the first request.'
          : undefined
      }
      flush
    >
      {renderWithLoader({ offerings, providers, connections })(({ connections }) =>
        hasRows ? (
          <List>
            {showMetorial && <MetorialRow />}
            {options?.map(option => (
              <ProviderRow
                key={option.slug}
                option={option}
                connections={connections.data.items}
              />
            ))}
          </List>
        ) : (
          <GatewayCardEmpty>
            No provider offers this model right now, so there’s nothing to set up yet.
          </GatewayCardEmpty>
        )
      )}
    </GatewayCard>
  );
};
