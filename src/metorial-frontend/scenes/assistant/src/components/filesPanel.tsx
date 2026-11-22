import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import {
  useAssistantAttachments,
  useAssistantConversationSkills,
  useAssistantFile,
  useAssistantFiles,
  useCurrentInstance,
  useCurrentOrganization,
  useDeleteAssistantAttachment,
  useDeleteAssistantFile,
  useDetachAssistantSkill,
  type AssistantFile,
  type AssistantFileArea
} from '@metorial/state';
import { Button, confirm, Panel, Select, Tabs, Text, theme } from '@metorial/ui';
import { RiArrowLeftLine } from '@remixicon/react';
import { useState } from 'react';
import styled from 'styled-components';
import { formatBytes } from '../lib/attachmentRules';
import { unavailableSkillHint } from './attachmentChips';
import { AttachmentContentView } from './attachmentPreview';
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

let AttachmentsListing = (p: {
  conversationId: string;
  onView: (attachment: { id: string; name: string }) => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let attachments = useAssistantAttachments(
    organization.data?.id,
    instance.data?.id,
    p.conversationId
  );
  let deleteAttachment = useDeleteAssistantAttachment();

  return (
    <>
      <deleteAttachment.RenderError />

      {renderWithLoader({ attachments })(({ attachments }) =>
        attachments.data.items.length ? (
          <FileList>
            {attachments.data.items.map(attachment => (
              <FileRow key={attachment.id}>
                <FileInfo>
                  <FilePath>{attachment.name}</FilePath>

                  <FileMeta>
                    <ToolMetaChip>
                      {attachment.kind == 'image' ? 'Image' : 'Text'}
                    </ToolMetaChip>
                    <Text size="1">{formatBytes(attachment.size)}</Text>
                    <Text size="1">Added {attachment.createdAt.toLocaleString()}</Text>
                  </FileMeta>
                </FileInfo>

                <FileActions>
                  <Button
                    type="button"
                    size="2"
                    variant="outline"
                    onClick={() => p.onView({ id: attachment.id, name: attachment.name })}
                  >
                    View
                  </Button>

                  <Button
                    type="button"
                    size="2"
                    variant="outline"
                    color="red"
                    disabled={deleteAttachment.isLoading}
                    onClick={() =>
                      confirm({
                        title: 'Remove Attachment',
                        description: `${attachment.name} will be removed from this conversation. Messages that referenced it will no longer show a preview.`,
                        confirmText: 'Remove',
                        onConfirm: () =>
                          void deleteAttachment.mutate({
                            organizationId: organization.data!.id,
                            instanceId: instance.data!.id,
                            assistantConversationId: p.conversationId,
                            assistantConversationAttachmentId: attachment.id
                          })
                      })
                    }
                  >
                    Remove
                  </Button>
                </FileActions>
              </FileRow>
            ))}
          </FileList>
        ) : (
          <Text size="2">No files have been attached to this conversation yet.</Text>
        )
      )}
    </>
  );
};

let AttachmentView = (p: {
  conversationId: string;
  attachment: { id: string; name: string };
  onBack: () => void;
}) => (
  <>
    <Toolbar>
      <Button
        type="button"
        size="2"
        variant="outline"
        iconLeft={<RiArrowLeftLine />}
        onClick={p.onBack}
      >
        All Attachments
      </Button>
    </Toolbar>

    <FilePath style={{ marginBottom: 12 }}>{p.attachment.name}</FilePath>

    <AttachmentContentView
      conversationId={p.conversationId}
      attachmentId={p.attachment.id}
      name={p.attachment.name}
    />
  </>
);

let SkillsListing = (p: { conversationId: string }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let skills = useAssistantConversationSkills(
    organization.data?.id,
    instance.data?.id,
    p.conversationId
  );
  let detachSkill = useDetachAssistantSkill();

  return (
    <>
      <detachSkill.RenderError />

      {renderWithLoader({ skills })(({ skills }) =>
        skills.data.items.length ? (
          <FileList>
            {skills.data.items.map(skill => (
              <FileRow key={skill.id}>
                <FileInfo>
                  <FilePath>{skill.name}</FilePath>

                  <FileMeta>
                    {!skill.available && (
                      <ToolMetaChip data-tone="warning">Unavailable</ToolMetaChip>
                    )}
                    {skill.description && <Text size="1">{skill.description}</Text>}
                    {!skill.available && <Text size="1">{unavailableSkillHint}</Text>}
                  </FileMeta>
                </FileInfo>

                <FileActions>
                  <Button
                    type="button"
                    size="2"
                    variant="outline"
                    color="red"
                    disabled={detachSkill.isLoading}
                    onClick={() =>
                      confirm({
                        title: 'Remove Skill',
                        description: `${skill.name} will no longer be available to the agent in this conversation.`,
                        confirmText: 'Remove',
                        onConfirm: () =>
                          void detachSkill.mutate({
                            organizationId: organization.data!.id,
                            instanceId: instance.data!.id,
                            assistantConversationId: p.conversationId,
                            skillId: skill.skillId
                          })
                      })
                    }
                  >
                    Remove
                  </Button>
                </FileActions>
              </FileRow>
            ))}
          </FileList>
        ) : (
          <Text size="2">No skills are attached to this conversation.</Text>
        )
      )}
    </>
  );
};

type FilesPanelTab = 'files' | 'attachments' | 'skills';

export let AssistantFilesPanel = (p: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  assistantId: string;
  conversationId?: string | null;
}) => {
  let [tab, setTab] = useState<FilesPanelTab>('files');
  let [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  let [selectedAttachment, setSelectedAttachment] = useState<{
    id: string;
    name: string;
  } | null>(null);

  let tabs = [
    { id: 'files', label: 'Files' },
    ...(p.conversationId
      ? [
          { id: 'attachments', label: 'Attachments' },
          { id: 'skills', label: 'Skills' }
        ]
      : [])
  ];

  return (
    <Panel.Wrapper
      isOpen={p.isOpen}
      onOpenChange={isOpen => {
        if (!isOpen) {
          setSelectedFileId(null);
          setSelectedAttachment(null);
        }
        p.onOpenChange(isOpen);
      }}
      width={720}
    >
      <Panel.Header>
        <Panel.Title>Agent Files</Panel.Title>
        <Panel.Description>
          Notes and memories the agent saved for later, plus the files and skills attached to
          this conversation.
        </Panel.Description>
      </Panel.Header>

      <Panel.Content>
        {tabs.length > 1 && (
          <Tabs
            current={tab}
            tabs={tabs}
            action={id => {
              setTab(id as FilesPanelTab);
              setSelectedFileId(null);
              setSelectedAttachment(null);
            }}
          />
        )}

        {tab == 'files' &&
          (selectedFileId ? (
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
          ))}

        {tab == 'attachments' &&
          p.conversationId &&
          (selectedAttachment ? (
            <AttachmentView
              conversationId={p.conversationId}
              attachment={selectedAttachment}
              onBack={() => setSelectedAttachment(null)}
            />
          ) : (
            <AttachmentsListing
              conversationId={p.conversationId}
              onView={setSelectedAttachment}
            />
          ))}

        {tab == 'skills' && p.conversationId && (
          <SkillsListing conversationId={p.conversationId} />
        )}
      </Panel.Content>
    </Panel.Wrapper>
  );
};
