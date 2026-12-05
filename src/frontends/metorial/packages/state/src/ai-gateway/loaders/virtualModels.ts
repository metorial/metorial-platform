import {
  DashboardInstanceAiGatewayVirtualModelsApplyTemplateBody,
  DashboardInstanceAiGatewayVirtualModelsCreateBody,
  DashboardInstanceAiGatewayVirtualModelsCreateFromTemplateBody,
  DashboardInstanceAiGatewayVirtualModelsInsightsGetQuery,
  DashboardInstanceAiGatewayVirtualModelsListQuery,
  DashboardInstanceAiGatewayVirtualModelsReplayBody,
  DashboardInstanceAiGatewayVirtualModelsRollbackBody,
  DashboardInstanceAiGatewayVirtualModelsTestBody,
  DashboardInstanceAiGatewayVirtualModelsTestDraftBody,
  DashboardInstanceAiGatewayVirtualModelsUpdateBody,
  DashboardInstanceAiGatewayVirtualModelsValidateBody,
  DashboardInstanceAiGatewayVirtualModelsVersionsListQuery
} from '@metorial/dashboard-sdk';
import { createLoader, useMutation } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';

export let aiGatewayVirtualModelsLoader = createLoader({
  name: 'aiGatewayVirtualModels',
  parents: [],
  fetch: (i: { instanceId: string } & DashboardInstanceAiGatewayVirtualModelsListQuery) =>
    withAuth(sdk => sdk.aiGateway.virtualModels.list(i.instanceId, i)),
  mutators: {}
});

export let useAiGatewayVirtualModels = (
  instanceId: string | null | undefined,
  query?: DashboardInstanceAiGatewayVirtualModelsListQuery | null
) =>
  usePaginator(
    pagination =>
      aiGatewayVirtualModelsLoader.use(
        instanceId && query !== null ? { instanceId, ...pagination, ...(query ?? {}) } : null
      ),
    JSON.stringify([instanceId, query ?? {}])
  );

export let aiGatewayVirtualModelVersionsLoader = createLoader({
  name: 'aiGatewayVirtualModelVersions',
  parents: [],
  fetch: (
    i: {
      instanceId: string;
      virtualModelId: string;
    } & DashboardInstanceAiGatewayVirtualModelsVersionsListQuery
  ) => {
    let { instanceId, virtualModelId, ...query } = i;
    return withAuth(sdk =>
      sdk.aiGateway.virtualModels.versions.list(instanceId, virtualModelId, query)
    );
  },
  mutators: {}
});

export let useAiGatewayVirtualModelVersions = (
  instanceId: string | null | undefined,
  virtualModelId: string | null | undefined,
  query?: DashboardInstanceAiGatewayVirtualModelsVersionsListQuery
) =>
  usePaginator(
    pagination =>
      aiGatewayVirtualModelVersionsLoader.use(
        instanceId && virtualModelId
          ? { instanceId, virtualModelId, ...pagination, ...(query ?? {}) }
          : null
      ),
    JSON.stringify([instanceId, virtualModelId, query ?? {}])
  );

export let aiGatewayVirtualModelLoader = createLoader({
  name: 'aiGatewayVirtualModel',
  parents: [aiGatewayVirtualModelsLoader, aiGatewayVirtualModelVersionsLoader],
  fetch: (i: { instanceId: string; virtualModelId: string }) =>
    withAuth(sdk => sdk.aiGateway.virtualModels.get(i.instanceId, i.virtualModelId)),
  mutators: {
    update: async (
      body: DashboardInstanceAiGatewayVirtualModelsUpdateBody,
      { input: { instanceId, virtualModelId }, setOutput }
    ) => {
      let virtualModel = await withAuth(sdk =>
        sdk.aiGateway.virtualModels.update(instanceId, virtualModelId, body)
      );
      if (body.definition) setOutput(virtualModel);
      return virtualModel;
    },
    applyTemplate: async (
      body: DashboardInstanceAiGatewayVirtualModelsApplyTemplateBody,
      { input: { instanceId, virtualModelId }, setOutput }
    ) => {
      let virtualModel = await withAuth(sdk =>
        sdk.aiGateway.virtualModels.applyTemplate(instanceId, virtualModelId, body)
      );
      setOutput(virtualModel);
      return virtualModel;
    },
    delete: (_: {}, { input: { instanceId, virtualModelId } }) =>
      withAuth(sdk => sdk.aiGateway.virtualModels.delete(instanceId, virtualModelId)),
    rollback: (
      body: DashboardInstanceAiGatewayVirtualModelsRollbackBody,
      { input: { instanceId, virtualModelId } }
    ) =>
      withAuth(sdk => sdk.aiGateway.virtualModels.rollback(instanceId, virtualModelId, body))
  }
});

export let useAiGatewayVirtualModel = (
  instanceId: string | null | undefined,
  virtualModelId: string | null | undefined
) => {
  let data = aiGatewayVirtualModelLoader.use(
    instanceId && virtualModelId ? { instanceId, virtualModelId } : null
  );

  return {
    ...data,
    useUpdateMutator: data.useMutator('update'),
    useApplyTemplateMutator: data.useMutator('applyTemplate'),
    useDeleteMutator: data.useMutator('delete'),
    useRollbackMutator: data.useMutator('rollback')
  };
};

export let useCreateAiGatewayVirtualModel = aiGatewayVirtualModelsLoader.createExternalMutator(
  (i: DashboardInstanceAiGatewayVirtualModelsCreateBody & { instanceId: string }) => {
    let { instanceId, ...body } = i;
    return withAuth(sdk => sdk.aiGateway.virtualModels.create(instanceId, body));
  }
);

export let useCreateAiGatewayVirtualModelFromTemplate =
  aiGatewayVirtualModelsLoader.createExternalMutator(
    (
      i: DashboardInstanceAiGatewayVirtualModelsCreateFromTemplateBody & { instanceId: string }
    ) => {
      let { instanceId, ...body } = i;
      return withAuth(sdk => sdk.aiGateway.virtualModels.createFromTemplate(instanceId, body));
    }
  );

export let aiGatewayVirtualModelTemplatesLoader = createLoader({
  name: 'aiGatewayVirtualModelTemplates',
  parents: [],
  fetch: (i: { instanceId: string }) =>
    withAuth(sdk => sdk.aiGateway.virtualModelTemplates.list(i.instanceId)),
  mutators: {}
});

export let useAiGatewayVirtualModelTemplates = (instanceId: string | null | undefined) =>
  aiGatewayVirtualModelTemplatesLoader.use(instanceId ? { instanceId } : null);

export let aiGatewayVirtualModelVersionLoader = createLoader({
  name: 'aiGatewayVirtualModelVersion',
  parents: [],
  fetch: (i: { instanceId: string; virtualModelId: string; versionId: string }) =>
    withAuth(sdk =>
      sdk.aiGateway.virtualModels.versions.get(i.instanceId, i.virtualModelId, i.versionId)
    ),
  mutators: {}
});

export let useAiGatewayVirtualModelVersion = (
  instanceId: string | null | undefined,
  virtualModelId: string | null | undefined,
  versionId: string | null | undefined
) =>
  aiGatewayVirtualModelVersionLoader.use(
    instanceId && virtualModelId && versionId
      ? { instanceId, virtualModelId, versionId }
      : null
  );

export let aiGatewayVirtualModelInsightsLoader = createLoader({
  name: 'aiGatewayVirtualModelInsights',
  parents: [],
  fetch: (
    i: {
      instanceId: string;
      virtualModelId: string;
    } & DashboardInstanceAiGatewayVirtualModelsInsightsGetQuery
  ) => {
    let { instanceId, virtualModelId, ...query } = i;
    return withAuth(sdk =>
      sdk.aiGateway.virtualModels.insights.get(instanceId, virtualModelId, query)
    );
  },
  mutators: {}
});

export let useAiGatewayVirtualModelInsights = (
  instanceId: string | null | undefined,
  virtualModelId: string | null | undefined,
  query?: DashboardInstanceAiGatewayVirtualModelsInsightsGetQuery
) =>
  aiGatewayVirtualModelInsightsLoader.use(
    instanceId && virtualModelId ? { instanceId, virtualModelId, ...(query ?? {}) } : null
  );

let testAiGatewayVirtualModel = (
  i: DashboardInstanceAiGatewayVirtualModelsTestBody & {
    instanceId: string;
    virtualModelId: string;
  }
) => {
  let { instanceId, virtualModelId, ...body } = i;
  return withAuth(sdk => sdk.aiGateway.virtualModels.test(instanceId, virtualModelId, body));
};

export let useTestAiGatewayVirtualModel = () =>
  useMutation(testAiGatewayVirtualModel, { disableToast: true });

let testAiGatewayVirtualModelDraft = (
  i: DashboardInstanceAiGatewayVirtualModelsTestDraftBody & { instanceId: string }
) => {
  let { instanceId, ...body } = i;
  return withAuth(sdk => sdk.aiGateway.virtualModels.testDraft(instanceId, body));
};

export let useTestAiGatewayVirtualModelDraft = () =>
  useMutation(testAiGatewayVirtualModelDraft, { disableToast: true });

let validateAiGatewayVirtualModel = (
  i: DashboardInstanceAiGatewayVirtualModelsValidateBody & { instanceId: string }
) => {
  let { instanceId, ...body } = i;
  return withAuth(sdk => sdk.aiGateway.virtualModels.validate(instanceId, body));
};

export let useValidateAiGatewayVirtualModel = () =>
  useMutation(validateAiGatewayVirtualModel, { disableToast: true });

let replayAiGatewayVirtualModel = (
  i: DashboardInstanceAiGatewayVirtualModelsReplayBody & {
    instanceId: string;
    virtualModelId: string;
  }
) => {
  let { instanceId, virtualModelId, ...body } = i;
  return withAuth(sdk => sdk.aiGateway.virtualModels.replay(instanceId, virtualModelId, body));
};

export let useReplayAiGatewayVirtualModel = () => useMutation(replayAiGatewayVirtualModel);
