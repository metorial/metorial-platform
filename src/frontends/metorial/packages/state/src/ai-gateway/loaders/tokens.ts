import {
  DashboardInstanceAiGatewayConsumerLimitsUpdateBody,
  DashboardInstanceAiGatewayTokensCreateBody,
  DashboardInstanceAiGatewayTokensListQuery,
  DashboardInstanceAiGatewayTokensUpdateBody
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';

export let aiGatewayTokensLoader = createLoader({
  name: 'aiGatewayTokens',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayTokensListQuery) =>
    withAuth(sdk => sdk.aiGateway.tokens.list(i.instanceId, i)),
  mutators: {}
});

export let useAiGatewayTokens = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayTokensListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayTokensLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let aiGatewayTokenLoader = createLoader({
  name: 'aiGatewayToken',
  parents: [aiGatewayTokensLoader],
  fetch: (i: { instanceId: string; tokenId: string }) =>
    withAuth(sdk => sdk.aiGateway.tokens.get(i.instanceId, i.tokenId)),
  mutators: {
    update: (
      body: DashboardInstanceAiGatewayTokensUpdateBody,
      { input: { instanceId, tokenId } }
    ) => withAuth(sdk => sdk.aiGateway.tokens.update(instanceId, tokenId, body)),
    revoke: (_: {}, { input: { instanceId, tokenId } }) =>
      withAuth(sdk => sdk.aiGateway.tokens.revoke(instanceId, tokenId))
  }
});

export let useAiGatewayToken = (
  instanceId: string | null | undefined,
  tokenId: string | null | undefined
) => {
  let data = aiGatewayTokenLoader.use(instanceId && tokenId ? { instanceId, tokenId } : null);

  return {
    ...data,
    useUpdateMutator: data.useMutator('update'),
    useRevokeMutator: data.useMutator('revoke')
  };
};

export let useCreateAiGatewayToken = aiGatewayTokensLoader.createExternalMutator(
  (i: DashboardInstanceAiGatewayTokensCreateBody & { instanceId: string }) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.tokens.create(instanceId, body));
  },
  { disableToast: true }
);

export let aiGatewayConsumerLimitsLoader = createLoader({
  name: 'aiGatewayConsumerLimits',
  parents: [],
  fetch: (i: { instanceId: string; consumerId: string }) =>
    withAuth(sdk => sdk.aiGateway.consumerLimits.get(i.instanceId, i.consumerId)),
  mutators: {
    replace: (
      body: DashboardInstanceAiGatewayConsumerLimitsUpdateBody,
      { input: { instanceId, consumerId } }
    ) => withAuth(sdk => sdk.aiGateway.consumerLimits.update(instanceId, consumerId, body))
  }
});

export let useAiGatewayConsumerLimits = (
  instanceId: string | null | undefined,
  consumerId: string | null | undefined
) => {
  let data = aiGatewayConsumerLimitsLoader.use(
    instanceId && consumerId ? { instanceId, consumerId } : null
  );

  return {
    ...data,
    useReplaceMutator: data.useMutator('replace')
  };
};
