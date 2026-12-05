import { InitialLoadBoundary, renderWithLoader } from '@metorial/data-hooks';
import { DetailsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { Button, useCopy } from '@metorial/ui';
import { RiFileCopyLine, RiPlayLine } from '@remixicon/react';
import { Link, Outlet } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { useGatewayLinks, withGatewayQuery } from '../../../scenes/aiGateway/common/links';
import { LabLogo } from '../../../scenes/aiGateway/common/logos';
import { GatewayStatusBanner } from '../../../scenes/aiGateway/common/statusBanner';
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
          ? {
              id: data.id,
              name: data.name,
              description: data.description || `${data.lab.name} · ${data.slug}`
            }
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
