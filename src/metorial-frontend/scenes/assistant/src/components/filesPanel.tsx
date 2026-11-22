import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import {
  useAssistantFile,
  useAssistantFiles,
  useCurrentInstance,
  useCurrentOrganization,
  useDeleteAssistantFile,
  type AssistantFile,
  type AssistantFileArea
} from '@metorial/state';
import { Button, confirm, Panel, Select, Text, theme } from '@metorial/ui';
import { RiArrowLeftLine } from '@remixicon/react';
import { useState } from 'react';
import styled from 'styled-components';
import { getCodeLanguage, JsonBlock, ToolMetaChip } from './tools/shared';

let FileList = styled.div`
  display: flex;
  flex-direction: column;
`;

let FileRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid ${theme.colors.gray400};

  &:last-child {
    border-bottom: none;
  }
`;

let FileInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

let FilePath = styled.p`
  font-size: 13px;
  font-weight: 600;
  color: ${theme.colors.foreground};
  overflow-wrap: anywhere;
`;

let FileMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

let FileActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
`;

let Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
`;

let areaItems = [
  { id: 'all', label: 'All Files' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'memories', label: 'Memories' }
];

let formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

let areaLabel = (area: AssistantFileArea) => (area == 'memories' ? 'Memories' : 'Workspace');

let FileContent = (p: { assistantId: string; fileId: string; onBack: () => void }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let file = useAssistantFile(
    organization.data?.id,
    instance.data?.id,
    p.assistantId,
    p.fileId
  );

  return renderWithLoader({ file })(({ file }) => (
    <>
      <Toolbar>
        <Button
          type="button"
          size="2"
          variant="outline"
          iconLeft={<RiArrowLeftLine />}
          onClick={p.onBack}
        >
          All Files
        </Button>

        <FileMeta>
          <ToolMetaChip>{areaLabel(file.data.area)}</ToolMetaChip>
          <Text size="1">{formatBytes(file.data.byteSize)}</Text>
        </FileMeta>
      </Toolbar>

      <FilePath style={{ marginBottom: 12 }}>{file.data.path}</FilePath>

      {file.data.content ? (
        <JsonBlock
          value={file.data.content}
          language={getCodeLanguage(file.data.path)}
          lineNumbers
        />
      ) : (
        <Text size="2">This file is empty.</Text>
      )}
    </>
  ));
};

let FileListing = (p: { assistantId: string; onView: (file: AssistantFile) => void }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let [area, setArea] = useState<AssistantFileArea | 'all'>('all');
  let files = useAssistantFiles(organization.data?.id, instance.data?.id, p.assistantId, {
    limit: 50,
    order: 'asc',
    area: area == 'all' ? undefined : area
  });
  let deleteFile = useDeleteAssistantFile();

  return (
    <>
      <Toolbar>
        <Select
          size="2"
          label="Area"
          hideLabel
          value={area}
          onChange={value => setArea(value == 'all' ? 'all' : (value as AssistantFileArea))}
          items={areaItems}
        />
      </Toolbar>

      <deleteFile.RenderError />

      {renderWithPagination(files, {
        emptyState: <Text size="2">The agent has not saved any files yet.</Text>,
        hidePaginationWhenUnavailable: true
      })(({ data }) =>
        data.items.length ? (
          <FileList>
            {data.items.map(file => (
              <FileRow key={file.id}>
                <FileInfo>
                  <FilePath>{file.path}</FilePath>

                  <FileMeta>
                    <ToolMetaChip>{areaLabel(file.area)}</ToolMetaChip>
                    <Text size="1">{formatBytes(file.byteSize)}</Text>
                    <Text size="1">Updated {file.updatedAt.toLocaleString()}</Text>
                  </FileMeta>
                </FileInfo>

                <FileActions>
                  <Button
                    type="button"
                    size="2"
                    variant="outline"
                    onClick={() => p.onView(file)}
                  >
                    View
                  </Button>

                  <Button
                    type="button"
                    size="2"
                    variant="outline"
                    color="red"
                    disabled={deleteFile.isLoading}
                    onClick={() =>
                      confirm({
                        title: 'Delete File',
                        description: `${file.path} will be permanently deleted. The agent will no longer be able to use it.`,
                        confirmText: 'Delete',
                        onConfirm: () =>
                          void deleteFile.mutate({
                            organizationId: organization.data!.id,
                            instanceId: instance.data!.id,
                            assistantId: p.assistantId,
                            assistantFileId: file.id
                          })
                      })
                    }
                  >
                    Delete
                  </Button>
                </FileActions>
              </FileRow>
            ))}
          </FileList>
        ) : (
          <Text size="2">The agent has not saved any files yet.</Text>
        )
      )}
    </>
  );
};

export let AssistantFilesPanel = (p: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  assistantId: string;
}) => {
  let [selectedFileId, setSelectedFileId] = useState<string | null>(null);

  return (
    <Panel.Wrapper
      isOpen={p.isOpen}
      onOpenChange={isOpen => {
        if (!isOpen) setSelectedFileId(null);
        p.onOpenChange(isOpen);
      }}
      width={720}
    >
      <Panel.Header>
        <Panel.Title>Agent Files</Panel.Title>
        <Panel.Description>
          Notes and memories the agent saved for later. Deleting a file removes it for good.
        </Panel.Description>
      </Panel.Header>

      <Panel.Content>
        {selectedFileId ? (
          <FileContent
            assistantId={p.assistantId}
            fileId={selectedFileId}
            onBack={() => setSelectedFileId(null)}
          />
        ) : (
          <FileListing
            assistantId={p.assistantId}
            onView={file => setSelectedFileId(file.id)}
          />
        )}
      </Panel.Content>
    </Panel.Wrapper>
  );
};
