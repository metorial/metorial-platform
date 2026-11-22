import type {
  DashboardInstanceProjectsCreateBody,
  DashboardInstanceProjectsFilesCreateBody,
  DashboardInstanceProjectsFilesGetOutput,
  DashboardInstanceProjectsFilesListQuery,
  DashboardInstanceProjectsGetOutput,
  DashboardInstanceProjectsListQuery,
  DashboardInstanceProjectsSkillsAttachBody,
  DashboardInstanceProjectsSkillsListOutput,
  DashboardInstanceProjectsUpdateBody
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';

export type AssistantProject = DashboardInstanceProjectsGetOutput;
export type AssistantProjectFile = DashboardInstanceProjectsFilesGetOutput;
export type AssistantProjectSkill = DashboardInstanceProjectsSkillsListOutput['items'][number];

type ProjectScope = {
  organizationId: string;
  instanceId: string;
};

type ProjectIdScope = ProjectScope & {
  assistantProjectId: string;
};

let skillListLimit = 100;

export let isActiveAssistantProject = (
  project: { status: AssistantProject['status'] } | null | undefined
) => project?.status == 'active';

export let assistantProjectsLoader = createLoader({
  name: 'assistantProjects',
  parents: [],
  fetch: (i: ProjectScope & DashboardInstanceProjectsListQuery) =>
    withAuth(sdk => sdk.assistant.projects.list(i.instanceId, i)),
  mutators: {}
});

export let useAssistantProjects = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  query?: DashboardInstanceProjectsListQuery | null
) => {
  return usePaginator(
    pagination =>
      assistantProjectsLoader.use(
        organizationId && instanceId && query !== null
          ? {
              organizationId,
              instanceId,
              ...pagination,
              ...(query ?? {})
            }
          : null
      ),
    organizationId && instanceId ? `${organizationId}:${instanceId}` : null
  );
};

export let useCreateAssistantProject = assistantProjectsLoader.createExternalMutator(
  (i: ProjectScope & DashboardInstanceProjectsCreateBody) =>
    withAuth(sdk =>
      sdk.assistant.projects.create(i.instanceId, {
        name: i.name,
        description: i.description,
        instructions: i.instructions
      })
    ),
  {
    disableToast: true
  }
);

export let useDeleteAssistantProject = assistantProjectsLoader.createExternalMutator(
  (i: ProjectIdScope) =>
    withAuth(sdk => sdk.assistant.projects.delete(i.instanceId, i.assistantProjectId)),
  {
    disableToast: true
  }
);

export let assistantProjectLoader = createLoader({
  name: 'assistantProject',
  parents: [assistantProjectsLoader],
  fetch: (i: ProjectIdScope) =>
    withAuth(sdk => sdk.assistant.projects.get(i.instanceId, i.assistantProjectId)),
  mutators: {
    update: (
      i: DashboardInstanceProjectsUpdateBody,
      { input: { instanceId, assistantProjectId } }
    ) => withAuth(sdk => sdk.assistant.projects.update(instanceId, assistantProjectId, i))
  }
});

export let useAssistantProject = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantProjectId: string | null | undefined
) => {
  let project = assistantProjectLoader.use(
    organizationId && instanceId && assistantProjectId
      ? { organizationId, instanceId, assistantProjectId }
      : null
  );

  return {
    ...project,
    useUpdateMutator: project.useMutator('update')
  };
};

export let assistantProjectFilesLoader = createLoader({
  name: 'assistantProjectFiles',
  parents: [assistantProjectLoader],
  fetch: (i: ProjectIdScope & DashboardInstanceProjectsFilesListQuery) =>
    withAuth(sdk => sdk.assistant.projects.files.list(i.instanceId, i.assistantProjectId, i)),
  mutators: {}
});

export let useAssistantProjectFiles = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantProjectId: string | null | undefined,
  query?: DashboardInstanceProjectsFilesListQuery | null
) => {
  return usePaginator(
    pagination =>
      assistantProjectFilesLoader.use(
        organizationId && instanceId && assistantProjectId && query !== null
          ? {
              organizationId,
              instanceId,
              assistantProjectId,
              ...pagination,
              ...(query ?? {})
            }
          : null
      ),
    organizationId && instanceId && assistantProjectId
      ? `${organizationId}:${instanceId}:${assistantProjectId}`
      : null
  );
};

export let useCreateAssistantProjectFile = assistantProjectFilesLoader.createExternalMutator(
  (i: ProjectIdScope & DashboardInstanceProjectsFilesCreateBody) =>
    withAuth(sdk =>
      sdk.assistant.projects.files.create(i.instanceId, i.assistantProjectId, {
        fileId: i.fileId
      })
    ),
  {
    disableToast: true
  }
);

export let useDeleteAssistantProjectFile = assistantProjectFilesLoader.createExternalMutator(
  (i: ProjectIdScope & { assistantProjectFileId: string }) =>
    withAuth(sdk =>
      sdk.assistant.projects.files.delete(
        i.instanceId,
        i.assistantProjectId,
        i.assistantProjectFileId
      )
    ),
  {
    disableToast: true
  }
);

export let assistantProjectFileLoader = createLoader({
  name: 'assistantProjectFile',
  parents: [assistantProjectFilesLoader],
  fetch: (i: ProjectIdScope & { assistantProjectFileId: string }) =>
    withAuth(sdk =>
      sdk.assistant.projects.files.get(
        i.instanceId,
        i.assistantProjectId,
        i.assistantProjectFileId
      )
    ),
  mutators: {}
});

export let useAssistantProjectFile = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantProjectId: string | null | undefined,
  assistantProjectFileId: string | null | undefined
) => {
  return assistantProjectFileLoader.use(
    organizationId && instanceId && assistantProjectId && assistantProjectFileId
      ? { organizationId, instanceId, assistantProjectId, assistantProjectFileId }
      : null
  );
};

export let assistantProjectSkillsLoader = createLoader({
  name: 'assistantProjectSkills',
  parents: [assistantProjectLoader],
  fetch: (i: ProjectIdScope) =>
    withAuth(sdk =>
      sdk.assistant.projects.skills.list(i.instanceId, i.assistantProjectId, {
        limit: skillListLimit,
        order: 'asc'
      })
    ),
  mutators: {}
});

export let useAssistantProjectSkills = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantProjectId: string | null | undefined
) => {
  return assistantProjectSkillsLoader.use(
    organizationId && instanceId && assistantProjectId
      ? { organizationId, instanceId, assistantProjectId }
      : null
  );
};

export let useAttachAssistantProjectSkill = assistantProjectSkillsLoader.createExternalMutator(
  (i: ProjectIdScope & DashboardInstanceProjectsSkillsAttachBody) =>
    withAuth(sdk =>
      sdk.assistant.projects.skills.attach(i.instanceId, i.assistantProjectId, {
        skillId: i.skillId
      })
    ),
  {
    disableToast: true
  }
);

export let useDetachAssistantProjectSkill = assistantProjectSkillsLoader.createExternalMutator(
  (i: ProjectIdScope & { assistantProjectSkillId: string }) =>
    withAuth(sdk =>
      sdk.assistant.projects.skills.detach(
        i.instanceId,
        i.assistantProjectId,
        i.assistantProjectSkillId
      )
    ),
  {
    disableToast: true
  }
);
