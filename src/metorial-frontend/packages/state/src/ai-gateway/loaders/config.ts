import { DashboardInstanceAiGatewayConfigUpdateBody } from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { withAuth } from '../../user';

export let aiGatewayConfigLoader = createLoader({
  name: 'aiGatewayConfig',
  parents: [],
  fetch: (i: { instanceId: string }) =>
    withAuth(sdk => sdk.aiGateway.config.get(i.instanceId)),
  mutators: {
    update: (body: DashboardInstanceAiGatewayConfigUpdateBody, { input: { instanceId } }) =>
      withAuth(sdk => sdk.aiGateway.config.update(instanceId, body))
  }
});

export let useAiGatewayConfig = (instanceId: string | null | undefined) => {
  let data = aiGatewayConfigLoader.use(instanceId ? { instanceId } : null);

  return {
    ...data,
    useUpdateMutator: data.useMutator('update')
  };
};
