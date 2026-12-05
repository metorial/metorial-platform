import type {
  DashboardInstanceAiGatewayModelAccessEvaluateQuery,
  DashboardInstanceAiGatewayModelAccessGetPolicyQuery,
  DashboardInstanceAiGatewayModelAccessRulesCreateBody,
  DashboardInstanceAiGatewayModelAccessRulesListQuery,
  DashboardInstanceAiGatewayModelAccessRulesUpdateBody,
  DashboardInstanceAiGatewayModelAccessSearchTargetsQuery,
  DashboardInstanceAiGatewayModelAccessUpdatePolicyBody
} from '@metorial/dashboard-sdk';
import { createLoader, useMutation } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';

type InstanceRef = { instanceId: string };

export let aiGatewayModelAccessPolicyLoader = createLoader({
  name: 'aiGatewayModelAccessPolicy',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayModelAccessGetPolicyQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.modelAccess.getPolicy(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayModelAccessRulesLoader = createLoader({
  name: 'aiGatewayModelAccessRules',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayModelAccessRulesListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.modelAccessRules.list(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayModelAccessTargetsLoader = createLoader({
  name: 'aiGatewayModelAccessTargets',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayModelAccessSearchTargetsQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.modelAccess.searchTargets(instanceId, query));
  },
  mutators: {}
});

let refetchModelAccess = () => {
  aiGatewayModelAccessPolicyLoader.refetchAll();
  aiGatewayModelAccessRulesLoader.refetchAll();
};

let createModelAccessMutator =
  <I, O>(mutator: (data: I) => Promise<O>) =>
  () =>
    useMutation(mutator, { onSuccess: refetchModelAccess });

export let useAiGatewayModelAccessPolicy = (
  instanceId: string | null | undefined,
  query: DashboardInstanceAiGatewayModelAccessGetPolicyQuery | null
) =>
  aiGatewayModelAccessPolicyLoader.use(instanceId && query ? { instanceId, ...query } : null);

export let useAiGatewayModelAccessRules = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayModelAccessRulesListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayModelAccessRulesLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let useAiGatewayModelAccessTargets = (
  instanceId: string | null | undefined,
  query: DashboardInstanceAiGatewayModelAccessSearchTargetsQuery | null
) =>
  aiGatewayModelAccessTargetsLoader.use(instanceId && query ? { instanceId, ...query } : null);

export let useUpdateAiGatewayModelAccessPolicy = createModelAccessMutator(
  (i: InstanceRef & DashboardInstanceAiGatewayModelAccessUpdatePolicyBody) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.modelAccess.updatePolicy(instanceId, body));
  }
);

export let useSetAiGatewayModelAccessRules = createModelAccessMutator(
  (i: InstanceRef & DashboardInstanceAiGatewayModelAccessRulesCreateBody) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.modelAccessRules.create(instanceId, body));
  }
);

export let useUpdateAiGatewayModelAccessRule = createModelAccessMutator(
  (
    i: InstanceRef & { ruleId: string } & DashboardInstanceAiGatewayModelAccessRulesUpdateBody
  ) => {
    let { instanceId, ruleId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.modelAccessRules.update(instanceId, ruleId, body));
  }
);

export let useDeleteAiGatewayModelAccessRules = createModelAccessMutator(
  (i: InstanceRef & { ruleIds: string[] }) =>
    withAuth(sdk =>
      sdk.aiGateway.modelAccessRules.deleteMany(i.instanceId, { ruleIds: i.ruleIds })
    )
);

let evaluateAiGatewayModelAccess = (
  i: InstanceRef & DashboardInstanceAiGatewayModelAccessEvaluateQuery
) => {
  let { instanceId, ...query } = i;
  return withAuth(sdk => sdk.aiGateway.modelAccess.evaluate(instanceId, query));
};

export let useEvaluateAiGatewayModelAccess = () =>
  useMutation(evaluateAiGatewayModelAccess, { disableToast: true });
