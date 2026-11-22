import type {
  DashboardInstanceMemoriesListQuery,
  DashboardInstanceConversationsScopedFilesGetOutput,
  DashboardInstanceConversationsWorkspaceListQuery,
  DashboardInstanceProjectsMemoriesListQuery,
  DashboardInstanceProjectsWorkspaceListOutput,
  DashboardInstanceProjectsWorkspaceListQuery
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { usePaginator } from '../../lib/usePaginator';
import { withAuth } from '../../user';
import { assistantProjectLoader } from './projects';

export type AssistantScopedFile =
  DashboardInstanceProjectsWorkspaceListOutput['items'][number];
export type AssistantScopedFileWithContent =
  DashboardInstanceConversationsScopedFilesGetOutput;
export type AssistantScopedFileArea = AssistantScopedFile['area'];

type ProjectIdScope = {
  organizationId: string;
  instanceId: string;
  assistantProjectId: string;
};

type ConversationScope = {
  organizationId: string;
  instanceId: string;
  assistantConversationId: string;
};

export let assistantConversationWorkspaceLoader = createLoader({
  name: 'assistantConversationWorkspace',
  parents: [],
  fetch: (i: ConversationScope & DashboardInstanceConversationsWorkspaceListQuery) =>
    withAuth(sdk =>
      sdk.assistant.conversations.workspace.list(i.instanceId, i.assistantConversationId, i)
    ),
  mutators: {}
});

export let useAssistantConversationWorkspace = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined,
  query?: DashboardInstanceConversationsWorkspaceListQuery | null
) => {
  return usePaginator(
    pagination =>
      assistantConversationWorkspaceLoader.use(
        organizationId && instanceId && assistantConversationId && query !== null
          ? {
              organizationId,
              instanceId,
              assistantConversationId,
              ...pagination,
              ...(query ?? {})
            }
          : null
      ),
    organizationId && instanceId && assistantConversationId
      ? `${organizationId}:${instanceId}:${assistantConversationId}`
      : null
  );
};

export let assistantConversationScopedFileLoader = createLoader({
  name: 'assistantConversationScopedFile',
  parents: [assistantConversationWorkspaceLoader],
  fetch: (i: ConversationScope & { assistantScopedFileId: string }) =>
    withAuth(sdk =>
      sdk.assistant.conversations.scopedFiles.get(
        i.instanceId,
        i.assistantConversationId,
        i.assistantScopedFileId
      )
    ),
  mutators: {}
});

export let useAssistantConversationScopedFile = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined,
  assistantScopedFileId: string | null | undefined
) => {
  return assistantConversationScopedFileLoader.use(
    organizationId && instanceId && assistantConversationId && assistantScopedFileId
      ? { organizationId, instanceId, assistantConversationId, assistantScopedFileId }
      : null
  );
};

export let useDeleteAssistantConversationScopedFile =
  assistantConversationScopedFileLoader.createExternalMutator(
    (i: ConversationScope & { assistantScopedFileId: string }) =>
      withAuth(sdk =>
        sdk.assistant.conversations.scopedFiles.delete(
          i.instanceId,
          i.assistantConversationId,
          i.assistantScopedFileId
        )
      ),
    {
      disableToast: true
    }
  );

export let assistantProjectWorkspaceLoader = createLoader({
  name: 'assistantProjectWorkspace',
  parents: [assistantProjectLoader],
  fetch: (i: ProjectIdScope & DashboardInstanceProjectsWorkspaceListQuery) =>
    withAuth(sdk =>
      sdk.assistant.projects.workspace.list(i.instanceId, i.assistantProjectId, i)
    ),
  mutators: {}
});

export let useAssistantProjectWorkspace = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantProjectId: string | null | undefined,
  query?: DashboardInstanceProjectsWorkspaceListQuery | null
) => {
  return usePaginator(
    pagination =>
      assistantProjectWorkspaceLoader.use(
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

export let assistantProjectMemoriesLoader = createLoader({
  name: 'assistantProjectMemories',
  parents: [assistantProjectLoader],
  fetch: (i: ProjectIdScope & DashboardInstanceProjectsMemoriesListQuery) =>
    withAuth(sdk =>
      sdk.assistant.projects.memories.list(i.instanceId, i.assistantProjectId, i)
    ),
  mutators: {}
});

export let useAssistantProjectMemories = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantProjectId: string | null | undefined,
  query?: DashboardInstanceProjectsMemoriesListQuery | null
) => {
  return usePaginator(
    pagination =>
      assistantProjectMemoriesLoader.use(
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

export let assistantProjectScopedFileLoader = createLoader({
  name: 'assistantProjectScopedFile',
  parents: [assistantProjectWorkspaceLoader, assistantProjectMemoriesLoader],
  fetch: (i: ProjectIdScope & { assistantScopedFileId: string }) =>
    withAuth(sdk =>
      sdk.assistant.projects.scopedFiles.get(
        i.instanceId,
        i.assistantProjectId,
        i.assistantScopedFileId
      )
    ),
  mutators: {}
});

export let useAssistantProjectScopedFile = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantProjectId: string | null | undefined,
  assistantScopedFileId: string | null | undefined
) => {
  return assistantProjectScopedFileLoader.use(
    organizationId && instanceId && assistantProjectId && assistantScopedFileId
      ? { organizationId, instanceId, assistantProjectId, assistantScopedFileId }
      : null
  );
};

export let useDeleteAssistantProjectScopedFile =
  assistantProjectScopedFileLoader.createExternalMutator(
    (i: ProjectIdScope & { assistantScopedFileId: string }) =>
      withAuth(sdk =>
        sdk.assistant.projects.scopedFiles.delete(
          i.instanceId,
          i.assistantProjectId,
          i.assistantScopedFileId
        )
      ),
    {
      disableToast: true
    }
  );

type InstanceScope = { organizationId: string; instanceId: string };

export let assistantMemoriesLoader = createLoader({
  name: 'assistantMemories',
  parents: [],
  fetch: (i: InstanceScope & DashboardInstanceMemoriesListQuery) =>
    withAuth(sdk => sdk.assistant.memories.list(i.instanceId, i)),
  mutators: {}
});

export let useAssistantMemories = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  query?: DashboardInstanceMemoriesListQuery | null
) => {
  return usePaginator(
    pagination =>
      assistantMemoriesLoader.use(
        organizationId && instanceId && query !== null
          ? { organizationId, instanceId, ...pagination, ...(query ?? {}) }
          : null
      ),
    organizationId && instanceId ? `${organizationId}:${instanceId}` : null
  );
};

export let assistantMemoryLoader = createLoader({
  name: 'assistantMemory',
  parents: [assistantMemoriesLoader],
  fetch: (i: InstanceScope & { assistantScopedFileId: string }) =>
    withAuth(sdk => sdk.assistant.memories.get(i.instanceId, i.assistantScopedFileId)),
  mutators: {}
});

export let useAssistantMemory = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantScopedFileId: string | null | undefined
) => {
  return assistantMemoryLoader.use(
    organizationId && instanceId && assistantScopedFileId
      ? { organizationId, instanceId, assistantScopedFileId }
      : null
  );
};

export let useDeleteAssistantMemory = assistantMemoriesLoader.createExternalMutator(
  (i: InstanceScope & { assistantScopedFileId: string }) =>
    withAuth(sdk => sdk.assistant.memories.delete(i.instanceId, i.assistantScopedFileId)),
  {
    disableToast: true
  }
);
