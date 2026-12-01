import {
  DashboardInstanceAiGatewayExportsCreateBody,
  DashboardInstanceAiGatewayExportsListQuery,
  DashboardInstanceAiGatewayGuardrailsTestBody,
  DashboardInstanceAiGatewayLogDrainsCreateBody,
  DashboardInstanceAiGatewayLogDrainsListQuery,
  DashboardInstanceAiGatewayLogDrainsUpdateBody,
  DashboardInstanceAiGatewayPlaygroundSessionsCreateBody,
  DashboardInstanceAiGatewaySpendAlertsCreateBody,
  DashboardInstanceAiGatewaySpendAlertsListQuery,
  DashboardInstanceAiGatewaySpendAlertsUpdateBody,
  MetorialDashboardSDK
} from '@metorial/dashboard-sdk';
import { createLoader, useMutation } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';
import { aiGatewayUsageBreakdownLoader, aiGatewayUsageTimelineLoader } from './usage';

type CachePurgeBody = Parameters<MetorialDashboardSDK['aiGateway']['cache']['purge']>[1];

export let aiGatewaySpendAlertsLoader = createLoader({
  name: 'aiGatewaySpendAlerts',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewaySpendAlertsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.spendAlerts.list(instanceId, query));
  },
  mutators: {}
});

export let useAiGatewaySpendAlerts = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewaySpendAlertsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewaySpendAlertsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let aiGatewaySpendAlertLoader = createLoader({
  name: 'aiGatewaySpendAlert',
  parents: [aiGatewaySpendAlertsLoader],
  fetch: (i: { instanceId: string; spendAlertId: string }) =>
    withAuth(sdk => sdk.aiGateway.spendAlerts.get(i.instanceId, i.spendAlertId)),
  mutators: {
    update: (
      body: DashboardInstanceAiGatewaySpendAlertsUpdateBody,
      { input: { instanceId, spendAlertId } }
    ) => withAuth(sdk => sdk.aiGateway.spendAlerts.update(instanceId, spendAlertId, body)),
    delete: (_: {}, { input: { instanceId, spendAlertId } }) =>
      withAuth(sdk => sdk.aiGateway.spendAlerts.delete(instanceId, spendAlertId)),
    test: (_: {}, { input: { instanceId, spendAlertId } }) =>
      withAuth(sdk => sdk.aiGateway.spendAlerts.test(instanceId, spendAlertId))
  }
});

export let useAiGatewaySpendAlert = (
  instanceId: string | null | undefined,
  spendAlertId: string | null | undefined
) => {
  let data = aiGatewaySpendAlertLoader.use(
    instanceId && spendAlertId ? { instanceId, spendAlertId } : null
  );

  return {
    ...data,
    useUpdateMutator: data.useMutator('update'),
    useDeleteMutator: data.useMutator('delete'),
    useTestMutator: data.useMutator('test')
  };
};

export let useCreateAiGatewaySpendAlert = aiGatewaySpendAlertsLoader.createExternalMutator(
  (i: DashboardInstanceAiGatewaySpendAlertsCreateBody & { instanceId: string }) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.spendAlerts.create(instanceId, body));
  }
);

export let aiGatewayExportsLoader = createLoader({
  name: 'aiGatewayExports',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayExportsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.exports.list(instanceId, query));
  },
  mutators: {}
});

export let useAiGatewayExports = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayExportsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayExportsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let useCreateAiGatewayExport = aiGatewayExportsLoader.createExternalMutator(
  (i: DashboardInstanceAiGatewayExportsCreateBody & { instanceId: string }) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.exports.create(instanceId, body));
  }
);

export let aiGatewayLogDrainsLoader = createLoader({
  name: 'aiGatewayLogDrains',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayLogDrainsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.logDrains.list(instanceId, query));
  },
  mutators: {}
});

export let useAiGatewayLogDrains = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayLogDrainsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayLogDrainsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let aiGatewayLogDrainLoader = createLoader({
  name: 'aiGatewayLogDrain',
  parents: [aiGatewayLogDrainsLoader],
  fetch: (i: { instanceId: string; logDrainId: string }) =>
    withAuth(sdk => sdk.aiGateway.logDrains.get(i.instanceId, i.logDrainId)),
  mutators: {
    update: (
      body: DashboardInstanceAiGatewayLogDrainsUpdateBody,
      { input: { instanceId, logDrainId } }
    ) => withAuth(sdk => sdk.aiGateway.logDrains.update(instanceId, logDrainId, body)),
    delete: (_: {}, { input: { instanceId, logDrainId } }) =>
      withAuth(sdk => sdk.aiGateway.logDrains.delete(instanceId, logDrainId)),
    rotateSecret: (_: {}, { input: { instanceId, logDrainId } }) =>
      withAuth(sdk => sdk.aiGateway.logDrains.rotateSecret(instanceId, logDrainId))
  }
});

export let useAiGatewayLogDrain = (
  instanceId: string | null | undefined,
  logDrainId: string | null | undefined
) => {
  let data = aiGatewayLogDrainLoader.use(
    instanceId && logDrainId ? { instanceId, logDrainId } : null
  );

  return {
    ...data,
    useUpdateMutator: data.useMutator('update'),
    useDeleteMutator: data.useMutator('delete'),
    useRotateSecretMutator: data.useMutator('rotateSecret')
  };
};

export let useCreateAiGatewayLogDrain = aiGatewayLogDrainsLoader.createExternalMutator(
  (i: DashboardInstanceAiGatewayLogDrainsCreateBody & { instanceId: string }) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.logDrains.create(instanceId, body));
  },
  { disableToast: true }
);

let createAiGatewaySession = (
  i: DashboardInstanceAiGatewayPlaygroundSessionsCreateBody & { instanceId: string }
) => {
  let { instanceId, ...body } = i;
  return withAuth(sdk => sdk.aiGateway.playground.sessions.create(instanceId, body));
};

export let useCreateAiGatewayPlaygroundSession = () =>
  useMutation(createAiGatewaySession, { disableToast: true });

let testAiGatewayGuardrails = (
  i: DashboardInstanceAiGatewayGuardrailsTestBody & { instanceId: string }
) => {
  let { instanceId, ...body } = i;
  return withAuth(sdk => sdk.aiGateway.guardrails.test(instanceId, body));
};

export let useTestAiGatewayGuardrails = () => useMutation(testAiGatewayGuardrails);

export let usePurgeAiGatewayCache = aiGatewayUsageBreakdownLoader.createExternalMutator(
  (i: CachePurgeBody & { instanceId: string }) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.cache.purge(instanceId, body));
  }
);

export let refetchAiGatewayUsage = () => {
  aiGatewayUsageBreakdownLoader.refetchAll();
  aiGatewayUsageTimelineLoader.refetchAll();
};
