import { Datalist, RenderDate, Skeleton, Spacer, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiCheckLine, RiCloseLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { GatewayCodeTabs } from '../common/codeTabs';
import { formatContext, formatPricePerMillion, formatTokens } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ProviderLogo } from '../common/logos';
import {
  capabilityLabels,
  gatewayCapabilities,
  getModelCapabilities,
  type GatewayModel
} from '../catalog/model';
import { ModelSlug } from '../catalog/modelDisplay';

let modalityLabels: Record<string, string> = {
  text: 'Text',
  image: 'Images',
  audio: 'Audio',
  video: 'Video',
  pdf: 'PDFs',
  file: 'Files'
};

let Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

let Checklist = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 8px 16px;
`;

let CheckItem = styled.li<{ $on: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: ${p => (p.$on ? theme.colors.gray900 : theme.colors.gray500)};

  svg {
    color: ${p => (p.$on ? theme.colors.green900 : theme.colors.gray500)};
    flex-shrink: 0;
  }
`;

let Source = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
`;

let formatModalities = (modalities: string[]) =>
  modalities.length ? modalities.map(m => modalityLabels[m] ?? m).join(', ') : '—';

let price = (value: number | null | undefined) => formatPricePerMillion(value);

let PricingBox = ({ model }: { model: GatewayModel }) => {
  let links = useGatewayLinks();
  let pricing = model.pricing;

  return (
    <Box
      title="Pricing"
      description="USD per million tokens. Provider prices can differ; compare them on the Providers tab."
    >
      {pricing ? (
        <Datalist
          variant="table"
          items={[
            { label: 'Input', value: price(pricing.input) },
            { label: 'Output', value: price(pricing.output) }
          ]}
        />
      ) : (
        <Text size="2" color="gray600">
          No provider lists a price for this model.
        </Text>
      )}

      {pricing && (
        <Source>
          <ProviderLogo provider={pricing.provider} size={20} />
          <Text size="1" color="gray600">
            {pricing.available
              ? 'Cheapest route you can use, at the price you are billed'
              : 'Cheapest listed price. None of your routes serve this model yet'}
            {' · '}
            <Link to={links.modelHref(model.slug, 'providers')}>Compare Providers</Link>
          </Text>
        </Source>
      )}
    </Box>
  );
};

export let ModelOverview = ({ model }: { model: GatewayModel }) => {
  let access = useGatewayAccess();
  let capabilities = getModelCapabilities(model);

  return (
    <Stack>
      <Box title="About">
        {model.description && (
          <>
            <Text size="2">{model.description}</Text>
            <Spacer height={14} />
          </>
        )}
        <Datalist
          variant="table"
          items={[
            { label: 'Slug', value: <ModelSlug slug={model.slug} /> },
            { label: 'Lab', value: model.lab.name },
            ...(model.familySlug ? [{ label: 'Family', value: model.familySlug }] : []),
            {
              label: 'Released',
              value: model.releaseDate ? <RenderDate date={model.releaseDate} /> : '—'
            },
            { label: 'Weights', value: model.openWeights ? 'Open' : 'Closed' }
          ]}
        />
      </Box>

      <Box
        title="Use This Model"
        description="Call it by slug through any of the gateway’s APIs with a gateway token."
      >
        <GatewayCodeTabs model={model.slug} inferenceUrl={access.config.data?.inferenceUrl} />
      </Box>

      <PricingBox model={model} />

      <Box title="Limits">
        <Datalist
          variant="table"
          items={[
            { label: 'Context Window', value: `${formatContext(model.contextWindow)} tokens` },
            { label: 'Max Output', value: `${formatTokens(model.maxOutputTokens)} tokens` }
          ]}
        />
      </Box>

      <Box title="Capabilities">
        <Checklist>
          {gatewayCapabilities
            .filter(capability => capability != 'embeddings' || model.kind == 'embedding')
            .map(capability => {
              let on = capabilities.includes(capability);

              return (
                <CheckItem key={capability} $on={on}>
                  {on ? <RiCheckLine size={15} /> : <RiCloseLine size={15} />}
                  {capabilityLabels[capability]}
                </CheckItem>
              );
            })}
          <CheckItem $on={model.capabilities.temperature}>
            {model.capabilities.temperature ? (
              <RiCheckLine size={15} />
            ) : (
              <RiCloseLine size={15} />
            )}
            Temperature
          </CheckItem>
          <CheckItem $on={model.capabilities.attachments}>
            {model.capabilities.attachments ? (
              <RiCheckLine size={15} />
            ) : (
              <RiCloseLine size={15} />
            )}
            Attachments
          </CheckItem>
        </Checklist>

        <Spacer height={14} />

        <Datalist
          variant="table"
          items={[
            { label: 'Input', value: formatModalities(model.modalities.input) },
            { label: 'Output', value: formatModalities(model.modalities.output) }
          ]}
        />
      </Box>
    </Stack>
  );
};
