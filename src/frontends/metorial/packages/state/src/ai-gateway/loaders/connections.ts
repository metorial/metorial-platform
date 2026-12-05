import {
  DashboardInstanceAiGatewayProviderConnectionsCreateBody,
  DashboardInstanceAiGatewayProviderConnectionsListQuery,
  DashboardInstanceAiGatewayProviderConnectionsUpdateBody
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';
import { aiGatewayConfigLoader } from './config';

export let aiGatewayProviderConnectionsLoader = createLoader({
  name: 'aiGatewayProviderConnections',
  parents: [],
  fetch: (
    i: { instanceId: string } & DashboardInstanceAiGatewayProviderConnectionsListQuery
  ) => withAuth(sdk => sdk.aiGateway.providerConnections.list(i.instanceId, i)),
  mutators: {}
});

export let useAiGatewayProviderConnections = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayProviderConnectionsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayProviderConnectionsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let aiGatewayProviderConnectionLoader = createLoader({
  name: 'aiGatewayProviderConnection',
  parents: [aiGatewayProviderConnectionsLoader, aiGatewayConfigLoader],
  fetch: (i: { instanceId: string; connectionId: string }) =>
    withAuth(sdk => sdk.aiGateway.providerConnections.get(i.instanceId, i.connectionId)),
  mutators: {
    update: (
      body: DashboardInstanceAiGatewayProviderConnectionsUpdateBody,
      { input: { instanceId, connectionId } }
    ) =>
      withAuth(sdk =>
        sdk.aiGateway.providerConnections.update(instanceId, connectionId, body)
      ),
    delete: (_: {}, { input: { instanceId, connectionId } }) =>
      withAuth(sdk => sdk.aiGateway.providerConnections.delete(instanceId, connectionId)),
    check: (_: {}, { input: { instanceId, connectionId } }) =>
      withAuth(sdk => sdk.aiGateway.providerConnections.check(instanceId, connectionId)),
    enable: (_: {}, { input: { instanceId, connectionId } }) =>
      withAuth(sdk => sdk.aiGateway.providerConnections.enable(instanceId, connectionId)),
    disable: (_: {}, { input: { instanceId, connectionId } }) =>
      withAuth(sdk => sdk.aiGateway.providerConnections.disable(instanceId, connectionId))
  }
});

export let useAiGatewayProviderConnection = (
  instanceId: string | null | undefined,
  connectionId: string | null | undefined
) => {
  let data = aiGatewayProviderConnectionLoader.use(
    instanceId && connectionId ? { instanceId, connectionId } : null
  );

  return {
    ...data,
    useUpdateMutator: data.useMutator('update'),
    useDeleteMutator: data.useMutator('delete'),
    useCheckMutator: data.useMutator('check'),
    useEnableMutator: data.useMutator('enable'),
    useDisableMutator: data.useMutator('disable')
  };
};

export let useCreateAiGatewayProviderConnection =
  aiGatewayProviderConnectionsLoader.createExternalMutator(
    (i: DashboardInstanceAiGatewayProviderConnectionsCreateBody & { instanceId: string }) => {
      let { instanceId, ...body } = i;
      return withAuth(sdk => sdk.aiGateway.providerConnections.create(instanceId, body));
    }
  );

export let useSetAiGatewayProviderConnectionEnabled =
  aiGatewayProviderConnectionsLoader.createExternalMutator(
    (i: { instanceId: string; connectionId: string; enabled: boolean }) =>
      withAuth(sdk =>
        i.enabled
          ? sdk.aiGateway.providerConnections.enable(i.instanceId, i.connectionId)
          : sdk.aiGateway.providerConnections.disable(i.instanceId, i.connectionId)
      )
  );
