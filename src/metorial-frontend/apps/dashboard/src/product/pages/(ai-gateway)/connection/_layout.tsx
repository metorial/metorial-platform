import { InitialLoadBoundary, renderWithLoader } from '@metorial/data-hooks';
import { DetailsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { Badge, Text } from '@metorial/ui';
import { RiPauseLine, RiPlayLine, RiRefreshLine } from '@remixicon/react';
import { Outlet } from 'react-router-dom';
import { useInstanceContext } from '../../../lib/dataList';
import { formatUsd } from '../../../scenes/aiGateway/common/format';
import { useGatewayLinks } from '../../../scenes/aiGateway/common/links';
import { ProviderLogo } from '../../../scenes/aiGateway/common/logos';
import { GatewayStatusBanner } from '../../../scenes/aiGateway/common/statusBanner';
import { recentDays } from '../../../scenes/aiGateway/catalog/range';
import { useRecentUsageBy } from '../../../scenes/aiGateway/connections/data';
import {
  ConnectionStatusBadge,
  useCurrentConnection
} from '../../../scenes/aiGateway/connections/shared';

export let AiGatewayConnectionLayout = () => {
  let { organization, project, instance } = useInstanceContext();
  let links = useGatewayLinks();
  let { access, connectionId, connection } = useCurrentConnection();

  let check = connection.useCheckMutator();
  let enable = connection.useEnableMutator();
  let disable = connection.useDisableMutator();

  let usage = useRecentUsageBy(access.instanceId, 'provider_connection', {
    providerConnectionId: connectionId
  });

  let data = connection.data;
  let isDisabled = data?.status == 'disabled';

  return (
    <DetailsLayout
      entity={data ? { id: data.id, name: data.name, description: data.provider.name } : null}
      avatar={
        data
          ? size => <ProviderLogo provider={data.provider} size={size >= 48 ? 48 : 24} />
          : undefined
      }
      breadcrumbs={[
        {
          label: 'Provider Connections',
          to: Paths.instance.aiGateway.connections(organization, project, instance)
        },
        { label: data?.name, to: links.connectionHref(connectionId) }
      ]}
      tabs={[
        { label: 'Overview', to: links.connectionHref(connectionId) },
        { label: 'Models', to: links.connectionHref(connectionId, 'models') },
        { label: 'Pricing', to: links.connectionHref(connectionId, 'pricing') },
        { label: 'Usage', to: links.connectionHref(connectionId, 'usage') },
        { label: 'Settings', to: links.connectionHref(connectionId, 'settings') }
      ]}
      actions={
        access.canWrite && data
          ? [
              isDisabled
                ? {
                    label: 'Enable',
                    variant: 'outline',
                    iconLeft: <RiPlayLine />,
                    loading: enable.isLoading,
                    onClick: () => enable.mutate({})
                  }
                : {
                    label: 'Disable',
                    variant: 'outline',
                    iconLeft: <RiPauseLine />,
                    loading: disable.isLoading,
                    onClick: () => disable.mutate({})
                  },
              {
                label: 'Check Now',
                iconLeft: <RiRefreshLine />,
                disabled: isDisabled,
                loading: check.isLoading,
                success: check.isSuccess,
                onClick: () => check.mutate({})
              }
            ]
          : []
      }
      attributes={
        data
          ? [
              { label: 'Status', value: <ConnectionStatusBadge connection={data} /> },
              { label: 'Priority', value: <Text size="2">{data.priority}</Text> },
              { label: 'Key', value: <Text size="2">{data.credentialHint ?? '—'}</Text> },
              {
                label: 'Zero Retention',
                value: data.features.zdr ? (
                  <Badge color="green" size="1">
                    On
                  </Badge>
                ) : (
                  <Text size="2">Off</Text>
                )
              },
              {
                label: `Spend · ${recentDays}d`,
                value: (
                  <Text size="2">{formatUsd(usage.breakdown.data?.total.costUsd ?? 0)}</Text>
                )
              }
            ]
          : []
      }
    >
      <GatewayStatusBanner config={access.config.data} />

      <InitialLoadBoundary>
        {renderWithLoader({ connection })(() => (
          <Outlet />
        ))}
      </InitialLoadBoundary>
    </DetailsLayout>
  );
};
