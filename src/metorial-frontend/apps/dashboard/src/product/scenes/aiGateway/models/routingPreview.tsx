import type { DashboardInstanceAiGatewayRoutingPreviewOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayProviders, useAiGatewayRoutePreview } from '@metorial/state';
import { Badge, Button, Checkbox, Spacer, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiAddLine, RiRouteLine } from '@remixicon/react';
import React, { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { GatewayEmptyState } from '../common/emptyState';
import { formatPricePerMillion } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ProviderLogo } from '../common/logos';
import type { GatewayModel } from '../catalog/model';
import { useAddConnection } from '../connections/createDialog';
import { useAllProviderConnections } from '../connections/data';

type Candidate = DashboardInstanceAiGatewayRoutingPreviewOutput['candidates'][number];

let zdrParam = 'zdr';

let Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(240px, 1fr);
  gap: 20px;
  align-items: start;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

let List = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

let Item = styled.li<{ $muted: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  opacity: ${p => (p.$muted ? 0.55 : 1)};
`;

let Position = styled.span`
  width: 20px;
  font-size: 12px;
  font-weight: 600;
  color: ${theme.colors.gray600};
  text-align: center;
`;

let Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
`;

let Prices = styled.div`
  text-align: right;
  font-size: 12px;
  color: ${theme.colors.gray700};
  white-space: nowrap;
`;

let CandidateRow = ({
  candidate,
  index,
  fallbacksEnabled,
  providerNames,
  connectionNames
}: {
  candidate: Candidate;
  index: number;
  fallbacksEnabled: boolean;
  providerNames: Map<string, string>;
  connectionNames: Map<string, string>;
}) => {
  let links = useGatewayLinks();
  let notTried = index > 0 && !fallbacksEnabled;
  let providerName = providerNames.get(candidate.provider) ?? candidate.provider;
  let customer = candidate.connectionOwner == 'customer' ? candidate : null;

  return (
    <Item $muted={notTried}>
      <Position>{index + 1}</Position>
      <ProviderLogo provider={customer ? candidate.provider : 'metorial'} size={28} />

      <Body>
        <Text size="2" weight="strong">
          {customer ? (
            <Link to={links.connectionHref(customer.connectionId)}>
              {connectionNames.get(customer.connectionId) ?? providerName}
            </Link>
          ) : (
            `${providerName} via Metorial`
          )}
        </Text>
        <Text size="1" color="gray600">
          {customer
            ? `Your ${providerName} connection · ${customer.vendorModelId}${customer.pricingSource == 'connection' ? ' · Custom pricing' : ''}`
            : 'Billed on your Metorial invoice'}
        </Text>
      </Body>

      <Prices>
        {formatPricePerMillion(candidate.pricing?.text?.input)} in
        <br />
        {formatPricePerMillion(candidate.pricing?.text?.output)} out
      </Prices>

      {notTried ? (
        <Badge color="gray" size="1">
          Not Tried
        </Badge>
      ) : index == 0 ? (
        <Badge color="green" size="1">
          First Choice
        </Badge>
      ) : (
        <Badge color="gray" size="1">
          Fallback
        </Badge>
      )}
    </Item>
  );
};

let NoRoute = ({ message }: { message?: string }) => {
  let access = useGatewayAccess();
  let addConnection = useAddConnection();

  return (
    <GatewayEmptyState
      compact
      icon={<RiRouteLine />}
      title="No provider can serve this model"
      description={
        message ??
        'Connect a provider that offers this model, or turn on models billed via Metorial.'
      }
      actions={
        access.canWrite ? (
          <Button size="2" iconLeft={<RiAddLine />} onClick={() => addConnection()}>
            Add Connection
          </Button>
        ) : undefined
      }
    />
  );
};

export let ModelRoutingPreview = ({ model }: { model: GatewayModel }) => {
  let access = useGatewayAccess();
  let [params, setParams] = useSearchParams();

  let settings = access.config.data?.settings;
  let instanceRequiresZdr = !!settings?.zeroDataRetention.required;
  let zdr = instanceRequiresZdr || params.get(zdrParam) == '1';
  let fallbacksEnabled = settings?.fallbacks.enabled ?? true;

  let setZdr = useCallback(
    (checked: boolean) =>
      setParams(
        current => {
          let next = new URLSearchParams(current);
          if (checked) next.set(zdrParam, '1');
          else next.delete(zdrParam);
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  let preview = useAiGatewayRoutePreview(access.instanceId, {
    model: model.slug,
    requiredFeatures: zdr ? ['zdr'] : undefined
  });
  let providers = useAiGatewayProviders(access.instanceId);
  let connections = useAllProviderConnections(access.instanceId);

  let providerNames = new Map((providers.data?.items ?? []).map(p => [p.slug, p.name]));
  let connectionNames = new Map((connections.data?.items ?? []).map(c => [c.id, c.name]));

  return (
    <Layout>
      <Box
        title="Route Preview"
        description="The order the gateway would try providers for a request to this model right now."
      >
        {renderWithLoader(
          { preview },
          { error: error => <NoRoute message={error.message} /> }
        )(({ preview }) =>
          preview.data.candidates.length ? (
            <List>
              {preview.data.candidates.map((candidate, index) => (
                <CandidateRow
                  key={`${candidate.connectionOwner}-${index}`}
                  candidate={candidate}
                  index={index}
                  fallbacksEnabled={fallbacksEnabled}
                  providerNames={providerNames}
                  connectionNames={connectionNames}
                />
              ))}
            </List>
          ) : (
            <NoRoute />
          )
        )}
      </Box>

      <Box title="Request Requires" description="Providers that can’t meet these are skipped.">
        <Checkbox
          label="Zero Data Retention"
          description={
            instanceRequiresZdr
              ? 'Required for every request on this instance.'
              : 'Only providers that don’t store prompts or outputs.'
          }
          checked={zdr}
          disabled={instanceRequiresZdr}
          onCheckedChange={setZdr}
        />

        <Spacer height={16} />

        <Text size="1" color="gray600">
          {fallbacksEnabled
            ? 'Fallbacks are on: when a provider fails, the gateway moves on to the next one.'
            : 'Fallbacks are off: only the first choice is tried. Turn them on in Settings.'}
        </Text>
      </Box>
    </Layout>
  );
};
