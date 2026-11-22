import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import {
  useAssistantConversationScopedFile,
  useAssistantConversationWorkspace,
  useAssistantProjectMemories,
  useAssistantProjectScopedFile,
  useAssistantProjectWorkspace,
  useCurrentInstance,
  useCurrentOrganization,
  useDeleteAssistantConversationScopedFile,
  useDeleteAssistantProjectScopedFile,
  type AssistantScopedFileArea
} from '@metorial/state';
import { Button, confirm, Text } from '@metorial/ui';
import { RiArrowLeftLine } from '@remixicon/react';
import { formatBytes } from '../lib/attachmentRules';
import {
  FileActions,
  FileInfo,
  FileList,
  FileMeta,
  FilePath,
  FileRow,
  FileToolbar
} from './fileList';
import { getCodeLanguage, JsonBlock, ToolMetaChip } from './tools/shared';

let scopedFilePageSize = 25;

export let scopedAreaLabels: Record<AssistantScopedFileArea, string> = {
  personal_memories: 'Personal Memory',
  conversation_workspace: 'Scratch',
  project_workspace: 'Project Workspace',
  project_memories: 'Project Memory'
};

export type FileRowData = {
  id: string;
  path: string;
  size: number;
  updatedAt: Date;
};

export let confirmDeleteFile = (d: { path: string; note?: string; onConfirm: () => void }) =>
  confirm({
    title: 'Delete File',
    description: `${d.path} will be permanently deleted. The agent will no longer be able to use it.${d.note ? ` ${d.note}` : ''}`,
    confirmText: 'Delete',
    onConfirm: d.onConfirm
  });

export let FileRows = (p: {
  files: FileRowData[];
  emptyText: string;
  isDeleting?: boolean;
  onView: (file: FileRowData) => void;
  onDelete: (file: FileRowData) => void;
}) =>
  p.files.length ? (
    <FileList>
      {p.files.map(file => (
        <FileRow key={file.id}>
          <FileInfo>
            <FilePath>{file.path}</FilePath>

            <FileMeta>
              <Text size="1">{formatBytes(file.size)}</Text>
              <Text size="1">Updated {file.updatedAt.toLocaleString()}</Text>
            </FileMeta>
          </FileInfo>

          <FileActions>
            <Button type="button" size="2" variant="outline" onClick={() => p.onView(file)}>
              View
            </Button>

            <Button
              type="button"
              size="2"
              variant="outline"
              color="red"
              disabled={p.isDeleting}
              onClick={() => p.onDelete(file)}
            >
              Delete
            </Button>
          </FileActions>
        </FileRow>
      ))}
    </FileList>
  ) : (
    <Text size="2">{p.emptyText}</Text>
  );

export let ScopedFileDetailView = (p: {
  file: {
    path: string;
    size: number;
    content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  };
  areaLabel: string;
  backLabel: string;
  onBack: () => void;
}) => (
  <>
    <FileToolbar>
      <Button
        type="button"
        size="2"
        variant="outline"
        iconLeft={<RiArrowLeftLine />}
        onClick={p.onBack}
      >
        {p.backLabel}
      </Button>

      <FileMeta>
        <ToolMetaChip>{p.areaLabel}</ToolMetaChip>
        <Text size="1">{formatBytes(p.file.size)}</Text>
      </FileMeta>
    </FileToolbar>

    <FilePath style={{ marginBottom: 12 }}>{p.file.path}</FilePath>

    {p.file.content?.data && p.file.content.encoding == 'utf-8' ? (
      <JsonBlock
        value={p.file.content.data}
        language={getCodeLanguage(p.file.path)}
        lineNumbers
      />
    ) : p.file.content?.data ? (
      <Text size="2">This file is not text, so it cannot be previewed.</Text>
    ) : (
      <Text size="2">This file is empty.</Text>
    )}
  </>
);

export let ProjectScopedFileDetail = (p: {
  projectId: string;
  fileId: string;
  backLabel: string;
  onBack: () => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let file = useAssistantProjectScopedFile(
    organization.data?.id,
    instance.data?.id,
    p.projectId,
    p.fileId
  );

  return renderWithLoader({ file })(({ file }) => (
    <ScopedFileDetailView
      file={file.data}
      areaLabel={scopedAreaLabels[file.data.area]}
      backLabel={p.backLabel}
      onBack={p.onBack}
    />
  ));
};

export let ConversationScopedFileDetail = (p: {
  conversationId: string;
  fileId: string;
  backLabel: string;
  onBack: () => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let file = useAssistantConversationScopedFile(
    organization.data?.id,
    instance.data?.id,
    p.conversationId,
    p.fileId
  );

  return renderWithLoader({ file })(({ file }) => (
    <ScopedFileDetailView
      file={file.data}
      areaLabel={scopedAreaLabels[file.data.area]}
      backLabel={p.backLabel}
      onBack={p.onBack}
    />
  ));
};

export let ProjectAreaListing = (p: {
  projectId: string;
  area: 'workspace' | 'memories';
  emptyText: string;
  onView: (file: FileRowData) => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let workspace = useAssistantProjectWorkspace(
    organization.data?.id,
    instance.data?.id,
    p.area == 'workspace' ? p.projectId : null,
    { limit: scopedFilePageSize, order: 'asc' }
  );
  let memories = useAssistantProjectMemories(
    organization.data?.id,
    instance.data?.id,
    p.area == 'memories' ? p.projectId : null,
    { limit: scopedFilePageSize, order: 'asc' }
  );
  let deleteFile = useDeleteAssistantProjectScopedFile();

  return (
    <>
      <deleteFile.RenderError />

      {renderWithPagination(p.area == 'workspace' ? workspace : memories, {
        hidePaginationWhenUnavailable: true
      })(({ data }) => (
        <FileRows
          files={data.items}
          emptyText={p.emptyText}
          isDeleting={deleteFile.isLoading}
          onView={p.onView}
          onDelete={file =>
            confirmDeleteFile({
              path: file.path,
              note: 'Every conversation in this project will lose it.',
              onConfirm: () =>
                void deleteFile.mutate({
                  organizationId: organization.data!.id,
                  instanceId: instance.data!.id,
                  assistantProjectId: p.projectId,
                  assistantScopedFileId: file.id
                })
            })
          }
        />
      ))}
    </>
  );
};

export let ConversationWorkspaceListing = (p: {
  conversationId: string;
  emptyText: string;
  onView: (file: FileRowData) => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let files = useAssistantConversationWorkspace(
    organization.data?.id,
    instance.data?.id,
    p.conversationId,
    { limit: scopedFilePageSize, order: 'asc' }
  );
  let deleteFile = useDeleteAssistantConversationScopedFile();

  return (
    <>
      <deleteFile.RenderError />

      {renderWithPagination(files, { hidePaginationWhenUnavailable: true })(({ data }) => (
        <FileRows
          files={data.items}
          emptyText={p.emptyText}
          isDeleting={deleteFile.isLoading}
          onView={p.onView}
          onDelete={file =>
            confirmDeleteFile({
              path: file.path,
              onConfirm: () =>
                void deleteFile.mutate({
                  organizationId: organization.data!.id,
                  instanceId: instance.data!.id,
                  assistantConversationId: p.conversationId,
                  assistantScopedFileId: file.id
                })
            })
          }
        />
      ))}
    </>
  );
};
