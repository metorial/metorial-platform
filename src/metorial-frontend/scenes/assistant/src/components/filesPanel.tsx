import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import {
  useAssistantAttachments,
  useAssistantConversationSkills,
  useAssistantMemories,
  useAssistantMemory,
  useCurrentInstance,
  useCurrentOrganization,
  useDeleteAssistantAttachment,
  useDeleteAssistantMemory,
  useDetachAssistantSkill
} from '@metorial/state';
import { Button, confirm, Panel, Tabs, Text } from '@metorial/ui';
import { RiArrowLeftLine } from '@remixicon/react';
import { useState } from 'react';
import { formatBytes } from '../lib/attachmentRules';
import { unavailableSkillHint } from './attachmentChips';
import { AttachmentContentView } from './attachmentPreview';
import {
  FileActions,
  FileInfo,
  FileList,
  FileMeta,
  FilePath,
  FileRow,
  FileSection,
  FileSectionDescription,
  FileSectionTitle,
  FileToolbar
} from './fileList';
import { ProjectFilesTab } from './projectFilesTab';
import { ProjectSkillsTab } from './projectSkillsTab';
import {
  ConversationScopedFileDetail,
  ConversationWorkspaceListing,
  ProjectAreaListing,
  ProjectScopedFileDetail,
  ScopedFileDetailView,
  FileRows,
  confirmDeleteFile,
  scopedAreaLabels,
  type FileRowData
} from './scopedFiles';
import { ToolMetaChip } from './tools/shared';

let personalFilePageSize = 25;

type SelectedFile =
  | { section: 'scratch'; id: string }
  | { section: 'project_workspace'; id: string }
  | { section: 'project_memory'; id: string }
  | { section: 'personal'; id: string };

let sectionBackLabels: Record<SelectedFile['section'], string> = {
  scratch: 'All Files',
  project_workspace: 'All Files',
  project_memory: 'All Files',
  personal: 'All Files'
};

let PersonalMemoryDetail = (p: { fileId: string; onBack: () => void }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let file = useAssistantMemory(organization.data?.id, instance.data?.id, p.fileId);

  return renderWithLoader({ file })(({ file }) => (
    <ScopedFileDetailView
      file={{
        path: file.data.path,
        size: file.data.size,
        content: file.data.content
      }}
      areaLabel={scopedAreaLabels.personal_memories}
      backLabel={sectionBackLabels.personal}
      onBack={p.onBack}
    />
  ));
};

let PersonalMemoryListing = (p: { onView: (file: FileRowData) => void }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let files = useAssistantMemories(organization.data?.id, instance.data?.id, {
    limit: personalFilePageSize,
    order: 'asc'
  });
  let deleteFile = useDeleteAssistantMemory();

  return (
    <>
      <deleteFile.RenderError />

      {renderWithPagination(files, { hidePaginationWhenUnavailable: true })(({ data }) => (
        <FileRows
          files={data.items.map(file => ({
            id: file.id,
            path: file.path,
            size: file.size,
            updatedAt: file.updatedAt
          }))}
          emptyText="The agent has not saved any personal memories yet."
          isDeleting={deleteFile.isLoading}
          onView={p.onView}
          onDelete={file =>
            confirmDeleteFile({
              path: file.path,
              note: 'It applies to all of your conversations, in and outside projects.',
              onConfirm: () =>
                void deleteFile.mutate({
                  organizationId: organization.data!.id,
                  instanceId: instance.data!.id,
                  assistantScopedFileId: file.id
                })
            })
          }
        />
      ))}
    </>
  );
};

let FilesSection = (p: { title: string; description: string; children: React.ReactNode }) => (
  <FileSection>
    <FileSectionTitle>{p.title}</FileSectionTitle>
    <FileSectionDescription>{p.description}</FileSectionDescription>

    {p.children}
  </FileSection>
);

let GroupedFiles = (p: { conversationId?: string | null; projectId?: string | null }) => {
  let [selected, setSelected] = useState<SelectedFile | null>(null);
  let back = () => setSelected(null);

  if (selected?.section == 'scratch' && p.conversationId) {
    return (
      <ConversationScopedFileDetail
        conversationId={p.conversationId}
        fileId={selected.id}
        backLabel={sectionBackLabels.scratch}
        onBack={back}
      />
    );
  }

  if (selected?.section == 'project_workspace' && p.projectId) {
    return (
      <ProjectScopedFileDetail
        projectId={p.projectId}
        fileId={selected.id}
        backLabel={sectionBackLabels.project_workspace}
        onBack={back}
      />
    );
  }

  if (selected?.section == 'project_memory' && p.projectId) {
    return (
      <ProjectScopedFileDetail
        projectId={p.projectId}
        fileId={selected.id}
        backLabel={sectionBackLabels.project_memory}
        onBack={back}
      />
    );
  }

  if (selected?.section == 'personal') {
    return <PersonalMemoryDetail fileId={selected.id} onBack={back} />;
  }

  return (
    <>
      {p.conversationId && (
        <FilesSection
          title="Scratch"
          description="Working files for this conversation only. They are not shared with other conversations."
        >
          <ConversationWorkspaceListing
            conversationId={p.conversationId}
            emptyText="The agent has not saved any scratch files in this conversation yet."
            onView={file => setSelected({ section: 'scratch', id: file.id })}
          />
        </FilesSection>
      )}

      {p.projectId && (
        <>
          <FilesSection
            title="Project Workspace"
            description="Working files shared by every conversation in this project."
          >
            <ProjectAreaListing
              projectId={p.projectId}
              area="workspace"
              emptyText="The agent has not saved any workspace files in this project yet."
              onView={file => setSelected({ section: 'project_workspace', id: file.id })}
            />
          </FilesSection>

          <FilesSection
            title="Project Memory"
            description="Notes the agent keeps for this project and reads in every conversation in it."
          >
            <ProjectAreaListing
              projectId={p.projectId}
              area="memories"
              emptyText="The agent has not saved any memories in this project yet."
              onView={file => setSelected({ section: 'project_memory', id: file.id })}
            />
          </FilesSection>
        </>
      )}

      <FilesSection
        title="Personal Memory"
        description="Notes the agent keeps about you across all of your conversations."
      >
        <PersonalMemoryListing
          onView={file => setSelected({ section: 'personal', id: file.id })}
        />
      </FilesSection>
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
    <FileToolbar>
      <Button
        type="button"
        size="2"
        variant="outline"
        iconLeft={<RiArrowLeftLine />}
        onClick={p.onBack}
      >
        All Attachments
      </Button>
    </FileToolbar>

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

type FilesPanelTab = 'files' | 'attachments' | 'skills' | 'project';

export let AssistantFilesPanel = (p: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  conversationId?: string | null;
  projectId?: string | null;
}) => {
  let [tab, setTab] = useState<FilesPanelTab>('files');
  let [selectedAttachment, setSelectedAttachment] = useState<{
    id: string;
    name: string;
  } | null>(null);
  let [filesKey, setFilesKey] = useState(0);

  let tabs = [
    { id: 'files', label: 'Files' },
    ...(p.conversationId
      ? [
          { id: 'attachments', label: 'Attachments' },
          { id: 'skills', label: 'Skills' }
        ]
      : []),
    ...(p.projectId ? [{ id: 'project', label: 'Project' }] : [])
  ];

  return (
    <Panel.Wrapper
      isOpen={p.isOpen}
      onOpenChange={isOpen => {
        if (!isOpen) {
          setSelectedAttachment(null);
          setFilesKey(key => key + 1);
        }
        p.onOpenChange(isOpen);
      }}
      width={720}
    >
      <Panel.Header>
        <Panel.Title>Agent Files</Panel.Title>
        <Panel.Description>
          Files and memories the agent saved, plus the files and skills attached to this
          conversation.
        </Panel.Description>
      </Panel.Header>

      <Panel.Content>
        {tabs.length > 1 && (
          <Tabs
            current={tab}
            tabs={tabs}
            action={id => {
              setTab(id as FilesPanelTab);
              setSelectedAttachment(null);
              setFilesKey(key => key + 1);
            }}
          />
        )}

        {tab == 'files' && (
          <GroupedFiles
            key={filesKey}
            conversationId={p.conversationId}
            projectId={p.projectId}
          />
        )}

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

        {tab == 'project' && p.projectId && (
          <>
            <FilesSection
              title="Project Files"
              description="Reference files every conversation in this project can read."
            >
              <ProjectFilesTab projectId={p.projectId} readOnly />
            </FilesSection>

            <FilesSection
              title="Project Skills"
              description="Skills the agent can use in every conversation in this project."
            >
              <ProjectSkillsTab projectId={p.projectId} readOnly />
            </FilesSection>
          </>
        )}
      </Panel.Content>
    </Panel.Wrapper>
  );
};
