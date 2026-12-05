import {
  DashboardInstanceAiGatewayAlertRecipientsCreateBody,
  DashboardInstanceAiGatewayAlertRecipientsListQuery,
  DashboardInstanceAiGatewayLimitAlertsCreateBody,
  DashboardInstanceAiGatewayLimitAlertsListQuery,
  DashboardInstanceAiGatewayLimitAlertsUpdateBody,
  DashboardInstanceAiGatewayLimitAlertTriggersListQuery,
  DashboardInstanceAiGatewayLimitsCreateBody,
  DashboardInstanceAiGatewayLimitsListQuery,
  DashboardInstanceAiGatewayLimitsUpdateBody
} from '@metorial/dashboard-sdk';
import { createLoader, useMutation } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';

type InstanceRef = { instanceId: string };

export let aiGatewayLimitsLoader = createLoader({
  name: 'aiGatewayLimits',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayLimitsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.limits.list(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayLimitAlertsLoader = createLoader({
  name: 'aiGatewayLimitAlerts',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayLimitAlertsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.limitAlerts.list(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayAlertRecipientsLoader = createLoader({
  name: 'aiGatewayAlertRecipients',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayAlertRecipientsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.alertRecipients.list(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayLimitAlertTriggersLoader = createLoader({
  name: 'aiGatewayLimitAlertTriggers',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayLimitAlertTriggersListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.limitAlertTriggers.list(instanceId, query));
  },
  mutators: {}
});

export let refetchAiGatewayLimitData = () => {
  aiGatewayLimitsLoader.refetchAll();
  aiGatewayLimitAlertsLoader.refetchAll();
  aiGatewayAlertRecipientsLoader.refetchAll();
  aiGatewayLimitAlertTriggersLoader.refetchAll();
};

let createLimitMutator =
  <I, O>(mutator: (data: I) => Promise<O>, opts?: { disableToast?: boolean }) =>
  () =>
    useMutation(mutator, {
      onSuccess: refetchAiGatewayLimitData,
      disableToast: opts?.disableToast
    });

type Query<T> = T | null | undefined;

export let useAiGatewayLimits = (
  instanceId: string | null | undefined,
  query?: Query<DashboardInstanceAiGatewayLimitsListQuery>
) =>
  usePaginator(
    pagination =>
      aiGatewayLimitsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let useCreateAiGatewayLimit = createLimitMutator(
  (i: DashboardInstanceAiGatewayLimitsCreateBody & InstanceRef) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.limits.create(instanceId, body));
  }
);

export let useUpdateAiGatewayLimit = createLimitMutator(
  (i: DashboardInstanceAiGatewayLimitsUpdateBody & InstanceRef & { limitId: string }) => {
    let { instanceId, limitId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.limits.update(instanceId, limitId, body));
  }
);

export let useDeleteAiGatewayLimit = createLimitMutator(
  (i: InstanceRef & { limitId: string }) =>
    withAuth(sdk => sdk.aiGateway.limits.delete(i.instanceId, i.limitId))
);

export let useAiGatewayLimitAlerts = (
  instanceId: string | null | undefined,
  query?: Query<DashboardInstanceAiGatewayLimitAlertsListQuery>
) =>
  usePaginator(
    pagination =>
      aiGatewayLimitAlertsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let useCreateAiGatewayLimitAlert = createLimitMutator(
  (i: DashboardInstanceAiGatewayLimitAlertsCreateBody & InstanceRef) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.limitAlerts.create(instanceId, body));
  }
);

export let useUpdateAiGatewayLimitAlert = createLimitMutator(
  (
    i: DashboardInstanceAiGatewayLimitAlertsUpdateBody & InstanceRef & { limitAlertId: string }
  ) => {
    let { instanceId, limitAlertId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.limitAlerts.update(instanceId, limitAlertId, body));
  }
);

export let useDeleteAiGatewayLimitAlert = createLimitMutator(
  (i: InstanceRef & { limitAlertId: string }) =>
    withAuth(sdk => sdk.aiGateway.limitAlerts.delete(i.instanceId, i.limitAlertId))
);

export let useTestAiGatewayLimitAlert = createLimitMutator(
  (i: InstanceRef & { limitAlertId: string }) =>
    withAuth(sdk => sdk.aiGateway.limitAlerts.test(i.instanceId, i.limitAlertId))
);

export let useAiGatewayAlertRecipients = (
  instanceId: string | null | undefined,
  query?: Query<DashboardInstanceAiGatewayAlertRecipientsListQuery>
) =>
  usePaginator(
    pagination =>
      aiGatewayAlertRecipientsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let useCreateAiGatewayAlertRecipient = createLimitMutator(
  (i: DashboardInstanceAiGatewayAlertRecipientsCreateBody & InstanceRef) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.alertRecipients.create(instanceId, body));
  }
);

export let useDeleteAiGatewayAlertRecipient = createLimitMutator(
  (i: InstanceRef & { alertRecipientId: string }) =>
    withAuth(sdk => sdk.aiGateway.alertRecipients.delete(i.instanceId, i.alertRecipientId))
);

export let useAiGatewayLimitAlertTriggers = (
  instanceId: string | null | undefined,
  query?: Query<DashboardInstanceAiGatewayLimitAlertTriggersListQuery>
) =>
  usePaginator(
    pagination =>
      aiGatewayLimitAlertTriggersLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );
