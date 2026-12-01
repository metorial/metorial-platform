import { InitialLoadBoundary, renderWithLoader } from '@metorial/data-hooks';
import { DetailsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { Button, Text, useCopy } from '@metorial/ui';
import { RiFileCopyLine, RiPlayLine } from '@remixicon/react';
import { Link, Outlet } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { formatContext } from '../../../scenes/aiGateway/common/format';
import { useGatewayLinks, withGatewayQuery } from '../../../scenes/aiGateway/common/links';
import { LabLogo } from '../../../scenes/aiGateway/common/logos';
import { GatewayStatusBadge } from '../../../scenes/aiGateway/common/statusBadge';
import { GatewayStatusBanner } from '../../../scenes/aiGateway/common/statusBanner';
import {
  AvailabilityBadge,
  CapabilityIcons,
  ModelPriceText
} from '../../../scenes/aiGateway/catalog/modelDisplay';
import { useCurrentModel } from '../../../scenes/aiGateway/models/shared';

export let AiGatewayModelLayout = () => {
  let { organization, project, instance } = useInstanceContext();
  let links = useGatewayLinks();
  let { access, slug, model } = useCurrentModel();

  let copy = useCopy(slug ?? undefined);
  let data = model.data;

  let playgroundHref = withGatewayQuery(
    Paths.instance.aiGateway.playground(organization, project, instance),
    { model: slug }
  );

  return (
    <DetailsLayout
      entity={
        data
          ? { id: data.id, name: data.name, description: `${data.lab.name} · ${data.slug}` }
          : null
      }
      avatar={
        data ? size => <LabLogo lab={data.lab} size={size >= 48 ? 48 : 24} /> : undefined
      }
      breadcrumbs={[
        {
          label: 'Model Catalog',
          to: Paths.instance.aiGateway.models(organization, project, instance)
        },
        { label: data?.name, to: links.modelHref(slug) }
      ]}
      tabs={[
        { label: 'Overview', to: links.modelHref(slug) },
        { label: 'Providers', to: links.modelHref(slug, 'providers') },
        { label: 'Routing', to: links.modelHref(slug, 'routing') },
        { label: 'Usage', to: links.modelHref(slug, 'usage') }
      ]}
      actions={[
        {
          label: copy.copied ? 'Copied' : 'Copy Slug',
          variant: 'outline',
          iconLeft: <RiFileCopyLine />,
          onClick: () => copy.copy()
        },
        {
          type: 'custom',
          render: () => (
            <Link to={playgroundHref}>
              <Button as="span" size="2" iconLeft={<RiPlayLine />}>
                Try in Playground
              </Button>
            </Link>
          )
        }
      ]}
      attributes={
        data
          ? [
              { label: 'Status', value: <GatewayStatusBadge status={data.status} size="1" /> },
              { label: 'Availability', value: <AvailabilityBadge model={data} /> },
              {
                label: 'Context',
                value: <Text size="2">{formatContext(data.contextWindow)}</Text>
              },
              {
                label: 'Input / 1M',
                value: <ModelPriceText model={data} direction="input" />
              },
              {
                label: 'Output / 1M',
                value: <ModelPriceText model={data} direction="output" />
              },
              { label: 'Capabilities', value: <CapabilityIcons model={data} /> }
            ]
          : []
      }
    >
      <GatewayStatusBanner config={access.config.data} />

      <InitialLoadBoundary>
        {renderWithLoader({ model })(() => (
          <Outlet />
        ))}
      </InitialLoadBoundary>
    </DetailsLayout>
  );
};
