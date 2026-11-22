import { Text } from '@metorial/ui';
import { useState } from 'react';
import { FileToolbar } from './fileList';
import { ProjectAreaListing, ProjectScopedFileDetail } from './scopedFiles';

let areaCopy = {
  workspace: {
    description:
      'Working files the agent created for this project. Every conversation in the project can read and change them.',
    emptyText: 'The agent has not saved any workspace files in this project yet.',
    backLabel: 'All Workspace Files'
  },
  memories: {
    description:
      'Notes the agent saved to remember across conversations in this project. They apply only to this project.',
    emptyText: 'The agent has not saved any memories in this project yet.',
    backLabel: 'All Memory Files'
  }
};

export let ProjectAreaTab = (p: { projectId: string; area: 'workspace' | 'memories' }) => {
  let [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  let copy = areaCopy[p.area];

  return selectedFileId ? (
    <ProjectScopedFileDetail
      projectId={p.projectId}
      fileId={selectedFileId}
      backLabel={copy.backLabel}
      onBack={() => setSelectedFileId(null)}
    />
  ) : (
    <>
      <FileToolbar>
        <Text size="2">{copy.description}</Text>
      </FileToolbar>

      <ProjectAreaListing
        projectId={p.projectId}
        area={p.area}
        emptyText={copy.emptyText}
        onView={file => setSelectedFileId(file.id)}
      />
    </>
  );
};
