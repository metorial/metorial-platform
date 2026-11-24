import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import {
  useAiGatewayUsageBreakdown,
  useAiGatewayVirtualModels,
  useAiGatewayVirtualModelTemplates
} from '@metorial/state';
import { Badge, Button, Spacer, Text, theme, Title } from '@metorial/ui';
import { ItemGrid } from '@metorial/ui-product';
import { RiAddLine, RiArrowRightLine, RiGitMergeLine } from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { GatewayEmptyState } from '../common/emptyState';
import { formatCount } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { LabLogo, VirtualModelIcon } from '../common/logos';
import { labSlugFromModel } from '../common/modelChip';
import { TemplateBadge, TemplateLogos, type VirtualModelTemplate } from './createDialog';
import { routingSummary, type VirtualModel } from './definition';
import { Mono } from './editor/styles';

let usageDays = 7;

let Meta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
`;

let MetaRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  color: ${theme.colors.gray600};
  font-size: 12px;
`;

let Logos = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
`;

let Footer = styled(MetaRow)`
  padding-top: 10px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let Slug = styled(Mono)`
  display: block;
  margin-bottom: 4px;
  color: ${theme.colors.gray650};
`;

let VirtualModelCard = ({
  virtualModel,
  requests
}: {
  virtualModel: VirtualModel;
  requests: number | null;
}) => {
  let links = useGatewayLinks();
  let summary = routingSummary(virtualModel.currentVersion?.definition);
  let version = virtualModel.currentVersion;

  return (
    <ItemGrid.Item
      variant="v2"
      icon={<VirtualModelIcon size={28} />}
      title={virtualModel.name}
      entity={{ id: virtualModel.id }}
      href={links.virtualModelHref(virtualModel.id)}
      description={
        <>
          <Slug>{virtualModel.slug}</Slug>
          {virtualModel.description}
        </>
      }
      bottom={
        <Meta>
          <MetaRow>
            <Logos>
              {summary.models.slice(0, 6).map(model => (
                <span key={model} title={model}>
                  <LabLogo lab={labSlugFromModel(model)} size={20} />
                </span>
              ))}
              <span style={{ marginLeft: 4 }}>
                {summary.models.length} {summary.models.length == 1 ? 'model' : 'models'} ·{' '}
                {summary.rules} {summary.rules == 1 ? 'rule' : 'rules'}
                {summary.decision ? ' · decision model' : ''}
              </span>
            </Logos>
            {virtualModel.warnings.length ? (
              <Badge color="orange" size="1">
                {virtualModel.warnings.length}{' '}
                {virtualModel.warnings.length == 1 ? 'warning' : 'warnings'}
              </Badge>
            ) : version ? (
              <Badge color="gray" size="1">
                v{version.number}
              </Badge>
            ) : null}
          </MetaRow>
          <Footer>
            <span>
              {requests === null ? '—' : formatCount(requests, { compact: true })} requests ·{' '}
              {usageDays}d
            </span>
            <span>Updated {formatRelativeTime(virtualModel.updatedAt)}</span>
          </Footer>
        </Meta>
      }
    />
  );
};

let TemplateCard = ({
  template,
  onUse
}: {
  template: VirtualModelTemplate;
  onUse?: () => void;
}) => (
  <ItemGrid.Item
    variant="v2"
    icon={<RiGitMergeLine size={24} color={theme.colors.gray700} />}
    title={template.name}
    description={template.description}
    onClick={onUse}
    disabled={!onUse}
    bottom={
      <Meta>
        <MetaRow>
          <TemplateLogos template={template} />
          <TemplateBadge template={template} />
        </MetaRow>
        {onUse && (
          <Footer>
            <span>
              {template.parameters.some(parameter => !parameter.available)
                ? 'Some suggested models need a connection'
                : `${template.parameters.length} models`}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Use Template <RiArrowRightLine size={14} />
            </span>
          </Footer>
        )}
      </Meta>
    }
  />
);

export let VirtualModelTemplates = ({
  instanceId,
  onUse
}: {
  instanceId: string | null | undefined;
  onUse?: (template: string) => void;
}) => {
  let templates = useAiGatewayVirtualModelTemplates(instanceId);

  return (
    <>
      <Title as="h3" size="3" weight="strong">
        Templates
      </Title>
      <Text size="2" color="gray600">
        Start from a proven routing pattern and adjust it.
      </Text>
      <Spacer height={12} />
      {renderWithLoader({ templates })(({ templates }) => (
        <ItemGrid.Root width="280px">
          {templates.data.items.map(template => (
            <TemplateCard
              key={template.slug}
              template={template}
              onUse={onUse ? () => onUse(template.slug) : undefined}
            />
          ))}
        </ItemGrid.Root>
      ))}
    </>
  );
};

export let VirtualModelList = ({
  instanceId,
  onCreate
}: {
  instanceId: string | null | undefined;
  onCreate?: (template?: string) => void;
}) => {
  let virtualModels = useAiGatewayVirtualModels(instanceId, {});

  let [range] = useState(() => {
    let to = new Date();
    return { from: new Date(to.getTime() - usageDays * 24 * 60 * 60 * 1000), to };
  });
  let usage = useAiGatewayUsageBreakdown(instanceId, { ...range, groupBy: 'virtual_model' });
  let requestsFor = (id: string) => {
    if (!usage.data) return null;
    return usage.data.rows.find(row => row.key == id)?.requests ?? 0;
  };

  return (
    <>
      {renderWithPagination(virtualModels, {
        emptyState: (
          <GatewayEmptyState
            icon={<RiGitMergeLine />}
            eyebrow="Virtual Models"
            title="Route requests with rules"
            description="Send easy prompts to cheap models and hard ones to premium models, split traffic for A/B tests, or move long documents to long-context models, all behind one model name."
            actions={
              onCreate ? (
                <Button size="2" iconLeft={<RiAddLine />} onClick={() => onCreate()}>
                  Start From a Template
                </Button>
              ) : undefined
            }
          />
        )
      })(({ data }) => (
        <ItemGrid.Root width="300px">
          {data.items.map(virtualModel => (
            <VirtualModelCard
              key={virtualModel.id}
              virtualModel={virtualModel}
              requests={requestsFor(virtualModel.id)}
            />
          ))}
        </ItemGrid.Root>
      ))}

      <Spacer height={34} />

      <VirtualModelTemplates instanceId={instanceId} onUse={onCreate} />
    </>
  );
};
