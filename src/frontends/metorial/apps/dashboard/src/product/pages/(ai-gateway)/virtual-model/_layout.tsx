import { InitialLoadBoundary, renderWithLoader } from '@metorial/data-hooks';
import { DetailsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { Text, theme, useCopy } from '@metorial/ui';
import { ID } from '@metorial/ui-product';
import { RiFileCopyLine } from '@remixicon/react';
import { Outlet } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useGatewayLinks } from '../../../scenes/aiGateway/common/links';
import { VirtualModelIcon } from '../../../scenes/aiGateway/common/logos';
import { GatewayStatusBanner } from '../../../scenes/aiGateway/common/statusBanner';
import { useVirtualModelDraft } from '../../../scenes/aiGateway/virtualModels/draft';
import {
  useCurrentVirtualModel,
  useLeaveDraftGuard
} from '../../../scenes/aiGateway/virtualModels/shared';

let UnsavedDot = styled.span`
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-left: 4px;
  border-radius: 50%;
  background: ${theme.colors.orange700};
  vertical-align: middle;
`;

export let AiGatewayVirtualModelLayout = () => {
  let { organization, project, instance } = useInstanceContext();
  let links = useGatewayLinks();
  let { access, instanceId, virtualModelId, virtualModel } = useCurrentVirtualModel();
  let data = virtualModel.data;
  let copy = useCopy(data?.slug);

  let draft = useVirtualModelDraft(instanceId, data);
  useLeaveDraftGuard(data?.id ?? null, draft.isDirty);

  let href = (...subPages: string[]) => links.virtualModelHref(virtualModelId, ...subPages);
  let live = data?.currentVersion;
  let definition = live?.definition;

  return (
    <DetailsLayout
      entity={
        data
          ? {
              id: data.id,
              name: data.name,
              description: data.description ?? undefined
            }
          : null
      }
      avatar={() => <VirtualModelIcon size={48} />}
      breadcrumbs={[
        {
          label: 'Virtual Models',
          to: Paths.instance.aiGateway.virtualModels(organization, project, instance)
        },
        { label: data?.name, to: href() }
      ]}
      tabs={[
        { label: 'Insights', to: href() },
        {
          label: draft.isDirty ? (
            <>
              Definition <UnsavedDot title="Unsaved draft" aria-label="Unsaved draft" />
            </>
          ) : (
            'Definition'
          ),
          to: href('definition')
        },
        { label: 'Test', to: href('test') },
        { label: 'Replay', to: href('replay') },
        {
          label: live ? (
            <>
              Versions{' '}
              <Text as="span" size="1" color="gray600">
                {live.number}
              </Text>
            </>
          ) : (
            'Versions'
          ),
          to: href('versions')
        },
        { label: 'Settings', to: href('settings') }
      ]}
      actions={[
        {
          label: copy.copied ? 'Copied' : 'Copy Model Name',
          variant: 'outline',
          iconLeft: <RiFileCopyLine />,
          onClick: () => copy.copy()
        }
      ]}
      attributes={
        data
          ? [
              { label: 'Model Name', value: <ID id={data.slug} /> },
              {
                label: 'Live Version',
                value: live
                  ? `v${live.number} · ${formatRelativeTime(live.createdAt)}`
                  : 'None'
              },
              { label: 'Decision Model', value: definition?.decision?.model ?? 'None' },
              {
                label: 'Stickiness',
                value: definition?.stickiness
                  ? `${definition.stickiness.metadataKey} · ${Math.round((definition.stickiness.ttlSeconds ?? 3600) / 60)}m`
                  : 'Off'
              }
            ]
          : []
      }
    >
      <GatewayStatusBanner config={access.config.data} />

      <InitialLoadBoundary>
        {renderWithLoader({ virtualModel })(() => (
          <Outlet />
        ))}
      </InitialLoadBoundary>
    </DetailsLayout>
  );
};
