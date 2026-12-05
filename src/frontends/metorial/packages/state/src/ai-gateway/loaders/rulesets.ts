import type {
  DashboardInstanceAiGatewayCustomRulesGetQuery,
  DashboardInstanceAiGatewayCustomRulesUpdateBody,
  DashboardInstanceAiGatewayEffectiveRulesGetQuery,
  DashboardInstanceAiGatewayRulesetAssignmentsAssignBody,
  DashboardInstanceAiGatewayRulesetAssignmentsListQuery,
  DashboardInstanceAiGatewayRulesetAssignmentsSetBody,
  DashboardInstanceAiGatewayRulesetAssignmentsUnassignBody,
  DashboardInstanceAiGatewayRulesetsCreateBody,
  DashboardInstanceAiGatewayRulesetsListQuery,
  DashboardInstanceAiGatewayRulesetsReorderBody,
  DashboardInstanceAiGatewayRulesetsUpdateBody
} from '@metorial/dashboard-sdk';
import { createLoader, useMutation } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';
import {
  aiGatewayLimitsLoader,
  aiGatewayLimitAlertsLoader,
  aiGatewayLimitAlertTriggersLoader
} from './limits';
import {
  aiGatewayModelAccessPolicyLoader,
  aiGatewayModelAccessRulesLoader
} from './modelAccess';

type InstanceRef = { instanceId: string };

type Query<T> = T | null | undefined;

let assignableGroupPortalLimit = 20;

let assignableGroupLimit = 10;

export let aiGatewayRulesetsLoader = createLoader({
  name: 'aiGatewayRulesets',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayRulesetsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.rulesets.list(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayRulesetLoader = createLoader({
  name: 'aiGatewayRuleset',
  parents: [],
  fetch: (i: InstanceRef & { rulesetId: string }) =>
    withAuth(sdk => sdk.aiGateway.rulesets.get(i.instanceId, i.rulesetId)),
  mutators: {}
});

export let aiGatewayCustomRulesLoader = createLoader({
  name: 'aiGatewayCustomRules',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayCustomRulesGetQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.customRules.get(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayRulesetAssignmentsLoader = createLoader({
  name: 'aiGatewayRulesetAssignments',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayRulesetAssignmentsListQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.rulesetAssignments.list(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayEffectiveRulesLoader = createLoader({
  name: 'aiGatewayEffectiveRules',
  parents: [],
  fetch: (i: InstanceRef & DashboardInstanceAiGatewayEffectiveRulesGetQuery) => {
    let { instanceId, ...query } = i;
    return withAuth(sdk => sdk.aiGateway.effectiveRules.get(instanceId, query));
  },
  mutators: {}
});

export let aiGatewayAssignableGroupsLoader = createLoader({
  name: 'aiGatewayAssignableGroups',
  parents: [],
  fetch: (i: InstanceRef & { search?: string }) =>
    withAuth(async sdk => {
      let portals = await sdk.portals.list(i.instanceId, {
        limit: assignableGroupPortalLimit
      });
      let lists = await Promise.all(
        portals.items.map(async portal => {
          let groups = await sdk.portals.consumerGroups.list(i.instanceId, portal.id, {
            limit: assignableGroupLimit,
            search: i.search
          });

          return groups.items
            .filter(group => !group.isDefault && !group.isDefaultEveryoneGroup)
            .map(group => ({ ...group, portal: { id: portal.id, name: portal.name } }));
        })
      );

      return { items: lists.flat() };
    }),
  mutators: {}
});

export let refetchAiGatewayRulesets = () => {
  aiGatewayRulesetsLoader.refetchAll();
  aiGatewayRulesetLoader.refetchAll();
  aiGatewayCustomRulesLoader.refetchAll();
  aiGatewayRulesetAssignmentsLoader.refetchAll();
  aiGatewayEffectiveRulesLoader.refetchAll();
  aiGatewayLimitsLoader.refetchAll();
  aiGatewayLimitAlertsLoader.refetchAll();
  aiGatewayLimitAlertTriggersLoader.refetchAll();
  aiGatewayModelAccessPolicyLoader.refetchAll();
  aiGatewayModelAccessRulesLoader.refetchAll();
};

let createRulesetMutator =
  <I, O>(mutator: (data: I) => Promise<O>) =>
  () =>
    useMutation(mutator, { onSuccess: refetchAiGatewayRulesets });

export let useAiGatewayRulesets = (
  instanceId: string | null | undefined,
  query?: Query<DashboardInstanceAiGatewayRulesetsListQuery>
) =>
  usePaginator(
    pagination =>
      aiGatewayRulesetsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let useAiGatewayRuleset = (
  instanceId: string | null | undefined,
  rulesetId: string | null | undefined
) => aiGatewayRulesetLoader.use(instanceId && rulesetId ? { instanceId, rulesetId } : null);

export let useAiGatewayCustomRules = (
  instanceId: string | null | undefined,
  query: Query<DashboardInstanceAiGatewayCustomRulesGetQuery>
) => aiGatewayCustomRulesLoader.use(instanceId && query ? { instanceId, ...query } : null);

export let useAiGatewayRulesetAssignments = (
  instanceId: string | null | undefined,
  query?: Query<DashboardInstanceAiGatewayRulesetAssignmentsListQuery>
) =>
  usePaginator(
    pagination =>
      aiGatewayRulesetAssignmentsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let useAiGatewayAssignableGroups = (
  instanceId: string | null | undefined,
  search?: string
) => aiGatewayAssignableGroupsLoader.use(instanceId ? { instanceId, search } : null);

export let useAiGatewayEffectiveRules = (
  instanceId: string | null | undefined,
  query: Query<DashboardInstanceAiGatewayEffectiveRulesGetQuery>
) => aiGatewayEffectiveRulesLoader.use(instanceId && query ? { instanceId, ...query } : null);

export let useCreateAiGatewayRuleset = createRulesetMutator(
  (i: DashboardInstanceAiGatewayRulesetsCreateBody & InstanceRef) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.rulesets.create(instanceId, body));
  }
);

export let useUpdateAiGatewayRuleset = createRulesetMutator(
  (i: DashboardInstanceAiGatewayRulesetsUpdateBody & InstanceRef & { rulesetId: string }) => {
    let { instanceId, rulesetId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.rulesets.update(instanceId, rulesetId, body));
  }
);

export let useDeleteAiGatewayRuleset = createRulesetMutator(
  (i: InstanceRef & { rulesetId: string }) =>
    withAuth(sdk => sdk.aiGateway.rulesets.delete(i.instanceId, i.rulesetId))
);

export let useReorderAiGatewayRuleset = createRulesetMutator(
  (i: DashboardInstanceAiGatewayRulesetsReorderBody & InstanceRef & { rulesetId: string }) => {
    let { instanceId, rulesetId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.rulesets.reorder(instanceId, rulesetId, body));
  }
);

export let useUpdateAiGatewayCustomRules = createRulesetMutator(
  (i: DashboardInstanceAiGatewayCustomRulesUpdateBody & InstanceRef) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.customRules.update(instanceId, body));
  }
);

export let useAssignAiGatewayRuleset = createRulesetMutator(
  (
    i: DashboardInstanceAiGatewayRulesetAssignmentsAssignBody &
      InstanceRef & { rulesetId: string }
  ) => {
    let { instanceId, rulesetId, ...body } = i;
    return withAuth(sdk =>
      sdk.aiGateway.rulesetAssignments.assign(instanceId, rulesetId, body)
    );
  }
);

export let useUnassignAiGatewayRuleset = createRulesetMutator(
  (
    i: DashboardInstanceAiGatewayRulesetAssignmentsUnassignBody &
      InstanceRef & { rulesetId: string }
  ) => {
    let { instanceId, rulesetId, ...body } = i;
    return withAuth(sdk =>
      sdk.aiGateway.rulesetAssignments.unassign(instanceId, rulesetId, body)
    );
  }
);

export let useSetAiGatewayRulesetAssignments = createRulesetMutator(
  (i: DashboardInstanceAiGatewayRulesetAssignmentsSetBody & InstanceRef) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.rulesetAssignments.set(instanceId, body));
  }
);
