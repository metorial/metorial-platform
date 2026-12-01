import { Badge, Text, theme, Tooltip } from '@metorial/ui';
import {
  RiBracesLine,
  RiBrainLine,
  RiDatabase2Line,
  RiImageLine,
  RiStackLine,
  RiToolsLine,
  type RemixiconComponentType
} from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { formatPricePerMillion } from '../common/format';
import { ProviderLogo } from '../common/logos';
import { GatewayStatusBadge } from '../common/statusBadge';
import {
  availabilityDescriptors,
  capabilityLabels,
  getAvailabilityKind,
  getModelAvailability,
  getModelCapabilities,
  type GatewayCapability,
  type GatewayModel
} from './model';

let capabilityIcons: Record<GatewayCapability, RemixiconComponentType> = {
  tools: RiToolsLine,
  vision: RiImageLine,
  reasoning: RiBrainLine,
  structured: RiBracesLine,
  caching: RiDatabase2Line,
  embeddings: RiStackLine
};

let Row = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

let IconWrap = styled.span`
  display: inline-flex;
  color: ${theme.colors.gray600};
`;

let LogoStack = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray600};
`;

export let ModelSlug = ({ slug }: { slug: string }) => <Mono>{slug}</Mono>;

export let CapabilityIcons = ({
  model
}: {
  model: Parameters<typeof getModelCapabilities>[0];
}) => {
  let capabilities = getModelCapabilities(model);
  if (!capabilities.length)
    return (
      <Text size="2" color="gray500">
        —
      </Text>
    );

  return (
    <Row>
      {capabilities.map(capability => {
        let Icon = capabilityIcons[capability];

        return (
          <Tooltip key={capability} content={capabilityLabels[capability]}>
            <IconWrap aria-label={capabilityLabels[capability]}>
              <Icon size={15} />
            </IconWrap>
          </Tooltip>
        );
      })}
    </Row>
  );
};

export let ModelStatusBadges = ({
  model
}: {
  model: Pick<GatewayModel, 'status' | 'openWeights'>;
}) => (
  <>
    {(model.status == 'preview' || model.status == 'deprecated') && (
      <GatewayStatusBadge status={model.status} size="1" />
    )}
    {model.openWeights && (
      <Badge color="gray" size="1">
        Open Weights
      </Badge>
    )}
  </>
);

export let AvailabilityBadge = ({ model }: { model: object }) => {
  let availability = getModelAvailability(model);
  if (!availability)
    return (
      <Text size="2" color="gray500">
        —
      </Text>
    );

  let descriptor = availabilityDescriptors[getAvailabilityKind(availability)];

  return (
    <Tooltip content={descriptor.description}>
      <span>
        <Badge color={descriptor.color} size="1">
          {descriptor.label}
        </Badge>
      </span>
    </Tooltip>
  );
};

export let ModelPriceText = ({
  model,
  direction
}: {
  model: Pick<GatewayModel, 'pricing'>;
  direction: 'input' | 'output';
}) => {
  let pricing = model.pricing;
  let text = (
    <Text as="span" size="2" color={pricing?.available === false ? 'gray600' : 'gray900'}>
      {formatPricePerMillion(pricing?.[direction])}
    </Text>
  );

  if (!pricing || pricing.available) return text;

  return (
    <Tooltip content="Cheapest listed price. None of your routes serve this model yet.">
      <span>{text}</span>
    </Tooltip>
  );
};

export let ServedByStack = ({ providers, max = 4 }: { providers: string[]; max?: number }) => {
  if (!providers.length)
    return (
      <Text size="2" color="gray500">
        —
      </Text>
    );

  let shown = providers.slice(0, max);
  let rest = providers.length - shown.length;

  return (
    <LogoStack>
      {shown.map(provider => (
        <ProviderLogo key={provider} provider={provider} size={20} />
      ))}
      {rest > 0 && (
        <Text as="span" size="1" color="gray600">
          +{rest}
        </Text>
      )}
    </LogoStack>
  );
};
