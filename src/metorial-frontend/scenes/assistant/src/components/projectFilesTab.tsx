import { renderWithLoader, renderWithPagination } from '@metorial/data-hooks';
import {
  useAssistantProjectFile,
  useAssistantProjectFiles,
  useCreateAssistantProjectFile,
  useCurrentInstance,
  useCurrentOrganization,
  useDeleteAssistantProjectFile,
  useUploadAssistantAttachmentFile
} from '@metorial/state';
import { Button, confirm, Error, Text } from '@metorial/ui';
import { RiArrowLeftLine, RiUploadLine } from '@remixicon/react';
import { useRef, useState } from 'react';
import styled from 'styled-components';
import { attachmentAccept, formatBytes } from '../lib/attachmentRules';
import { projectLimits, validateProjectFileBatch } from '../lib/projectRules';
import { FileContentPreview } from './attachmentPreview';
import {
  FileActions,
  FileInfo,
  FileList,
  FileMeta,
  FilePath,
  FileRow,
  FileToolbar
} from './fileList';
import { ToolMetaChip } from './tools/shared';

let projectFilePageSize = 50;

let UploaderWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex: 0 0 auto;
`;

let ProjectFileDetail = (p: {
  projectId: string;
  file: { id: string; name: string };
  onBack: () => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let file = useAssistantProjectFile(
    organization.data?.id,
    instance.data?.id,
    p.projectId,
    p.file.id
  );

  return (
    <>
      <FileToolbar>
        <Button
          type="button"
          size="2"
          variant="outline"
          iconLeft={<RiArrowLeftLine />}
          onClick={p.onBack}
        >
          All Files
        </Button>
      </FileToolbar>

      <FilePath style={{ marginBottom: 12 }}>{p.file.name}</FilePath>

      {renderWithLoader({ file })(({ file }) => (
        <FileContentPreview
          name={p.file.name}
          kind={file.data.kind}
          mediaType={file.data.mediaType}
          content={file.data.content}
        />
      ))}
    </>
  );
};

let ProjectFileUploader = (p: { projectId: string; existingCount: number }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let upload = useUploadAssistantAttachmentFile();
  let create = useCreateAssistantProjectFile();
  let inputRef = useRef<HTMLInputElement | null>(null);
  let [isUploading, setIsUploading] = useState(false);
  let [errors, setErrors] = useState<string[]>([]);

  let addFiles = async (files: File[]) => {
    if (!organization.data || !instance.data || !files.length) return;

    let { accepted, errors: rejected } = validateProjectFileBatch(files, p.existingCount);
    let failures = [...rejected];
    setErrors(failures);
    if (!accepted.length) return;

    setIsUploading(true);

    for (let { file } of accepted) {
      let [uploaded, uploadError] = await upload.mutate({
        instanceId: instance.data.id,
        file
      });

      if (uploadError || !uploaded) {
        failures.push(uploadError?.data.message ?? `${file.name} could not be uploaded.`);
        continue;
      }

      let [, createError] = await create.mutate({
        organizationId: organization.data.id,
        instanceId: instance.data.id,
        assistantProjectId: p.projectId,
        fileId: uploaded.id
      });

      if (createError) {
        failures.push(createError.data.message ?? `${file.name} could not be added.`);
      }
    }

    setErrors([...failures]);
    setIsUploading(false);
  };

  return (
    <UploaderWrap>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept={attachmentAccept}
        onChange={event => {
          let files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void addFiles(files);
        }}
      />

      <Button
        type="button"
        size="2"
        iconLeft={<RiUploadLine />}
        loading={isUploading}
        disabled={p.existingCount >= projectLimits.maxFiles}
        onClick={() => inputRef.current?.click()}
      >
        Add Files
      </Button>

      {errors.map(message => (
        <Error key={message} style={{ marginTop: 8 }}>
          {message}
        </Error>
      ))}
    </UploaderWrap>
  );
};

let ProjectFilesListing = (p: {
  projectId: string;
  readOnly?: boolean;
  onView: (file: { id: string; name: string }) => void;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let files = useAssistantProjectFiles(organization.data?.id, instance.data?.id, p.projectId, {
    limit: projectFilePageSize,
    order: 'asc'
  });
  let deleteFile = useDeleteAssistantProjectFile();

  return (
    <>
      {!p.readOnly && (
        <FileToolbar>
          <Text size="2">
            Files are available to the agent in every conversation in this project. Up to{' '}
            {projectLimits.maxFiles} files.
          </Text>

          <ProjectFileUploader
            projectId={p.projectId}
            existingCount={files.data?.items.length ?? 0}
          />
        </FileToolbar>
      )}

      <deleteFile.RenderError />

      {renderWithPagination(files, { hidePaginationWhenUnavailable: true })(({ data }) =>
        data.items.length ? (
          <FileList>
            {data.items.map(file => (
              <FileRow key={file.id}>
                <FileInfo>
                  <FilePath>{file.name}</FilePath>

                  <FileMeta>
                    <ToolMetaChip>{file.kind == 'image' ? 'Image' : 'Text'}</ToolMetaChip>
                    <Text size="1">{formatBytes(file.size)}</Text>
                    <Text size="1">Added {file.createdAt.toLocaleString()}</Text>
                  </FileMeta>
                </FileInfo>

                <FileActions>
                  <Button
                    type="button"
                    size="2"
                    variant="outline"
                    onClick={() => p.onView({ id: file.id, name: file.name })}
                  >
                    View
                  </Button>

                  {!p.readOnly && (
                    <Button
                      type="button"
                      size="2"
                      variant="outline"
                      color="red"
                      disabled={deleteFile.isLoading}
                      onClick={() =>
                        confirm({
                          title: 'Remove File',
                          description: `${file.name} will be removed from this project. Conversations in the project will no longer be able to read it.`,
                          confirmText: 'Remove',
                          onConfirm: () =>
                            void deleteFile.mutate({
                              organizationId: organization.data!.id,
                              instanceId: instance.data!.id,
                              assistantProjectId: p.projectId,
                              assistantProjectFileId: file.id
                            })
                        })
                      }
                    >
                      Remove
                    </Button>
                  )}
                </FileActions>
              </FileRow>
            ))}
          </FileList>
        ) : (
          <Text size="2">This project has no files yet.</Text>
        )
      )}
    </>
  );
};

export let ProjectFilesTab = (p: { projectId: string; readOnly?: boolean }) => {
  let [selected, setSelected] = useState<{ id: string; name: string } | null>(null);

  return selected ? (
    <ProjectFileDetail
      projectId={p.projectId}
      file={selected}
      onBack={() => setSelected(null)}
    />
  ) : (
    <ProjectFilesListing projectId={p.projectId} readOnly={p.readOnly} onView={setSelected} />
  );
};
