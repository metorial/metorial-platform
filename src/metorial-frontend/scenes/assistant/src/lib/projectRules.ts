import type { AssistantProject } from '@metorial/state';
import {
  validateAttachmentFile,
  type AttachmentCandidate,
  type AttachmentKind
} from './attachmentRules';

export type ProjectCounts = AssistantProject['counts'];

export type ProjectFormValues = {
  name: string;
  description: string;
  instructions: string;
};

export let projectLimits = {
  nameMaxLength: 100,
  descriptionMaxLength: 500,
  instructionsMaxLength: 8192,
  maxFiles: 25,
  maxSkills: 10
};

export let noProjectFilterId = 'all';

export let pluralize = (count: number, noun: string) =>
  `${count} ${noun}${count == 1 ? '' : 's'}`;

export let describeProjectContents = (counts: ProjectCounts) => {
  let parts = [
    counts.conversations > 0 ? pluralize(counts.conversations, 'conversation') : null,
    counts.files > 0 ? pluralize(counts.files, 'file') : null,
    counts.skills > 0 ? pluralize(counts.skills, 'skill') : null,
    counts.workspaceFiles > 0 ? pluralize(counts.workspaceFiles, 'workspace file') : null,
    counts.memoryFiles > 0 ? pluralize(counts.memoryFiles, 'memory file') : null
  ].filter((part): part is string => !!part);

  if (parts.length < 2) return parts.join('');

  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
};

export let getProjectDeletionDescription = (project: {
  name: string;
  counts: ProjectCounts;
}) => {
  let contents = describeProjectContents(project.counts);
  let summary = contents
    ? `${project.name} contains ${contents}, which will all be permanently deleted.`
    : `${project.name} is empty and will be permanently deleted.`;

  let conversationNote =
    project.counts.conversations > 0
      ? ' Deleting a project also deletes its conversations. To keep a conversation, move it out of the project first.'
      : ' Deleting a project also deletes its conversations.';

  return `${summary}${conversationNote} This cannot be undone.`;
};

export let buildCreateProjectBody = (values: ProjectFormValues) => ({
  name: values.name.trim(),
  description: values.description.trim() || undefined,
  instructions: values.instructions.trim() || undefined
});

export let buildUpdateProjectBody = (values: ProjectFormValues) => ({
  name: values.name.trim(),
  description: values.description.trim(),
  instructions: values.instructions.trim()
});

export let toProjectFormValues = (
  project: Pick<AssistantProject, 'name' | 'description' | 'instructions'> | null | undefined
): ProjectFormValues => ({
  name: project?.name ?? '',
  description: project?.description ?? '',
  instructions: project?.instructions ?? ''
});

export let isProjectFormChanged = (
  values: ProjectFormValues,
  project: Pick<AssistantProject, 'name' | 'description' | 'instructions'>
) => {
  let initial = toProjectFormValues(project);

  return (
    values.name.trim() != initial.name ||
    values.description.trim() != initial.description ||
    values.instructions.trim() != initial.instructions
  );
};

export let getRemainingProjectFileSlots = (currentCount: number) =>
  Math.max(projectLimits.maxFiles - currentCount, 0);

export let filterVisibleProjects = <T extends { status: AssistantProject['status'] }>(
  projects: T[]
) => projects.filter(project => project.status == 'active');

export let validateProjectFileBatch = <T extends AttachmentCandidate>(
  files: T[],
  existingCount: number
) => {
  let accepted: { file: T; kind: AttachmentKind }[] = [];
  let errors: string[] = [];

  for (let file of files) {
    let result = validateAttachmentFile(file);

    if (!result.ok) {
      errors.push(result.message);
      continue;
    }

    if (existingCount + accepted.length >= projectLimits.maxFiles) {
      errors.push(
        `A project can hold up to ${projectLimits.maxFiles} files. ${file.name} was not added.`
      );
      continue;
    }

    accepted.push({ file, kind: result.kind });
  }

  return { accepted, errors };
};
