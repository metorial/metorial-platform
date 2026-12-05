import type { DashboardInstanceAiGatewayRoutingPreviewOutput } from '@metorial/dashboard-sdk';
import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayModelOfferings, useAiGatewayProviders } from '@metorial/state';
import {
  Badge,
  Button,
  Datalist,
  RenderDate,
  Text,
  theme,
  Title,
  Tooltip
} from '@metorial/ui';
import { ID } from '@metorial/ui-product';
import {
  RiFileLine,
  RiFilePdf2Line,
  RiImageLine,
  RiMicLine,
  RiText,
  RiVideoLine,
  type RemixiconComponentType
} from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayAccess } from '../common/access';
import { formatContext, formatPricePerMillion, formatTokens } from '../common/format';
import { ProviderLogo } from '../common/logos';
import { GatewayStatusBadge } from '../common/statusBadge';
import {
  capabilityLabels,
  getModelCapabilities,
  isConnectableProvider,
  metorialProviderSlug,
  type GatewayModel,
  type GatewayProvider
} from '../catalog/model';
import { useAllProviderConnections } from '../connections/data';
import { getModelProviderOptions, openProviderKeyPanel } from './providerSetup';
import { useModelRoutePreview } from './shared';

type Candidate = DashboardInstanceAiGatewayRoutingPreviewOutput['candidates'][number];

let modalities: Record<string, { label: string; icon: RemixiconComponentType }> = {
  text: { label: 'Text', icon: RiText },
  image: { label: 'Images', icon: RiImageLine },
  audio: { label: 'Audio', icon: RiMicLine },
  video: { label: 'Video', icon: RiVideoLine },
  pdf: { label: 'PDFs', icon: RiFilePdf2Line },
  file: { label: 'Files', icon: RiFileLine }
};

let Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 14px;

  dl {
    align-items: baseline;
  }
`;

let SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

let ButtonLink = styled(Link)`
  && {
    border-bottom: none;
  }
`;

let UnavailablePrice = styled.span`
  color: ${theme.colors.gray600};
`;

let ModalityList = styled.span`
  display: block;
  margin-bottom: -4px;
`;

let Modality = styled.span`
  display: inline-block;
  margin: 0 12px 4px 0;
  white-space: nowrap;

  svg {
    margin-right: 5px;
    vertical-align: -2px;
    color: ${theme.colors.gray600};
  }
`;

let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

let RouteList = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  overflow: hidden;
`;

let RouteItem = styled.li`
  &:not(:last-child) {
    border-bottom: 1px solid ${theme.colors.gray300};
  }
`;

let RouteRow = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: none;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;

  &:not(:disabled) {
    cursor: pointer;
  }

  &:not(:disabled):hover {
    background: ${theme.colors.gray100};
  }
`;

let Position = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 999px;
  color: ${theme.colors.gray700};
  font-size: 11px;
  font-weight: 600;
`;

let RouteName = styled.span`
  display: flex;
  flex-direction: column;
  gap: 1px;
  flex: 1;
  min-width: 0;
`;

let AlsoOffered = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
`;

let TextButton = styled.button`
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  color: ${theme.colors.gray900};
  cursor: pointer;
  border-bottom: 1px dashed ${theme.colors.gray400};

  &:hover {
    border-bottom-color: ${theme.colors.foreground};
  }
`;

let Price = ({ model, direction }: { model: GatewayModel; direction: 'input' | 'output' }) => {
  let text = formatPricePerMillion(model.pricing?.[direction]);
  if (!model.pricing || model.pricing.available) return <>{text}</>;

  return (
    <Tooltip content="Cheapest listed price. None of your routes serve this model yet.">
      <UnavailablePrice>{text}</UnavailablePrice>
    </Tooltip>
  );
};

let Modalities = ({ values }: { values: string[] }) => {
  if (!values.length) return <>—</>;

  return (
    <ModalityList>
      {values.map(value => {
        let modality = modalities[value];
        let Icon = modality?.icon ?? RiFileLine;

        return (
          <Modality key={value}>
            <Icon size={14} />
            {modality?.label ?? value}
          </Modality>
        );
      })}
    </ModalityList>
  );
};

let AsideTitle = ({ children }: { children: React.ReactNode }) => (
  <Title as="h3" size="2" weight="strong">
    {children}
  </Title>
);

let ModelSpecs = ({ model }: { model: GatewayModel }) => {
  let capabilities = getModelCapabilities(model);

  return (
    <Section>
      <AsideTitle>Model</AsideTitle>

      <Datalist
        items={[
          { label: 'Context', value: formatContext(model.contextWindow) },
          { label: 'Max Output', value: formatTokens(model.maxOutputTokens) },
          { label: 'Input / 1M', value: <Price model={model} direction="input" /> },
          { label: 'Output / 1M', value: <Price model={model} direction="output" /> },
          { label: 'Accepts', value: <Modalities values={model.modalities.input} /> },
          { label: 'Returns', value: <Modalities values={model.modalities.output} /> }
        ]}
      />

      {capabilities.length > 0 && (
        <Chips>
          {capabilities.map(capability => (
            <Badge key={capability} color="gray" size="1">
              {capabilityLabels[capability]}
            </Badge>
          ))}
        </Chips>
      )}
    </Section>
  );
};

let RouteCandidate = ({
  candidate,
  index,
  fallbacksEnabled,
  providersBySlug,
  connectionNames
}: {
  candidate: Candidate;
  index: number;
  fallbacksEnabled: boolean;
  providersBySlug: Map<string, GatewayProvider>;
  connectionNames: Map<string, string>;
}) => {
  let access = useGatewayAccess();
  let provider = providersBySlug.get(candidate.provider);
  let providerName = provider?.name ?? candidate.provider;
  let role = index == 0 ? 'First choice' : fallbacksEnabled ? 'Fallback' : 'Not tried';
  let connectionName =
    candidate.connectionOwner == 'customer'
      ? connectionNames.get(candidate.connectionId)
      : null;
  let customer = candidate.connectionOwner == 'customer';

  return (
    <RouteItem>
      <RouteRow
        type="button"
        disabled={!customer}
        onClick={() =>
          openProviderKeyPanel(access.instanceId, {
            slug: candidate.provider,
            name: providerName,
            provider
          })
        }
      >
        <Position>{index + 1}</Position>
        <ProviderLogo
          provider={customer ? (provider ?? candidate.provider) : metorialProviderSlug}
          size={24}
        />
        <RouteName>
          <Text as="span" size="2" weight="strong" truncate>
            {customer
              ? (connectionName ?? providerName)
              : candidate.provider == metorialProviderSlug
                ? 'Metorial'
                : `${providerName} via Metorial`}
          </Text>
          <Text as="span" size="1" color="gray600" truncate>
            {customer ? `${role} · your key` : `${role} · billed by Metorial`}
          </Text>
        </RouteName>
      </RouteRow>
    </RouteItem>
  );
};

let ModelRoute = ({ model }: { model: GatewayModel }) => {
  let access = useGatewayAccess();
  let { organization, project, instance } = useInstanceContext();
  let preview = useModelRoutePreview(model.slug);
  let offerings = useAiGatewayModelOfferings(access.instanceId, { modelId: model.id });
  let providers = useAiGatewayProviders(access.instanceId);
  let connections = useAllProviderConnections(access.instanceId);

  let candidates = preview.data?.candidates ?? [];
  if (!candidates.length) return null;

  let fallbacksEnabled = access.config.data?.settings.fallbacks.enabled ?? true;

  return renderWithLoader({ offerings, providers, connections })(
    ({ offerings, providers, connections }) => {
      let providersBySlug = new Map(providers.data.items.map(p => [p.slug, p]));
      let connectionNames = new Map(connections.data.items.map(c => [c.id, c.name]));
      let routed = new Set(
        candidates.flatMap(c => (c.connectionOwner == 'customer' ? [c.provider] : []))
      );
      let addable = getModelProviderOptions(offerings.data.items, providers.data.items).filter(
        option =>
          option.provider && isConnectableProvider(option.provider) && !routed.has(option.slug)
      );

      return (
        <Section>
          <SectionHeader>
            <AsideTitle>Route</AsideTitle>
            <ButtonLink
              to={Paths.instance.aiGateway.connections(organization, project, instance)}
            >
              <Button as="span" size="2" variant="outline">
                Connections
              </Button>
            </ButtonLink>
          </SectionHeader>

          <RouteList>
            {candidates.map((candidate, index) => (
              <RouteCandidate
                key={`${candidate.connectionOwner}-${index}`}
                candidate={candidate}
                index={index}
                fallbacksEnabled={fallbacksEnabled}
                providersBySlug={providersBySlug}
                connectionNames={connectionNames}
              />
            ))}
          </RouteList>

          {addable.length > 0 && access.canWrite && (
            <AlsoOffered>
              <Text as="span" size="1" color="gray600">
                Also offered by
              </Text>
              {addable.map(option => (
                <TextButton
                  key={option.slug}
                  type="button"
                  onClick={() => openProviderKeyPanel(access.instanceId, option)}
                >
                  {option.name}
                </TextButton>
              ))}
            </AlsoOffered>
          )}
        </Section>
      );
    }
  );
};

let ModelAbout = ({ model }: { model: GatewayModel }) => (
  <Section>
    <AsideTitle>About</AsideTitle>

    <Datalist
      items={[
        ...(model.status != 'active'
          ? [{ label: 'Status', value: <GatewayStatusBadge status={model.status} size="1" /> }]
          : []),
        { label: 'Slug', value: <ID id={model.slug} /> },
        { label: 'Lab', value: model.lab.name },
        ...(model.familySlug ? [{ label: 'Family', value: model.familySlug }] : []),
        {
          label: 'Released',
          value: model.releaseDate ? (
            <RenderDate date={model.releaseDate} format="date" />
          ) : (
            '—'
          )
        },
        { label: 'Weights', value: model.openWeights ? 'Open' : 'Closed' }
      ]}
    />
  </Section>
);

export let ModelAside = ({ model }: { model: GatewayModel }) => (
  <>
    <ModelSpecs model={model} />
    <ModelRoute model={model} />
    <ModelAbout model={model} />
  </>
);
