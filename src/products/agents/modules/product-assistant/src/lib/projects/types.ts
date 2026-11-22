import type { Prisma, ProductAssistantProject } from '@metorial/db';

export let projectMountRoot = '/project';

export let storagePaths = {
  workspace: '/workspace',
  memories: '/memories',
  projectWorkspace: `${projectMountRoot}/workspace`,
  projectMemories: `${projectMountRoot}/memories`,
  projectFiles: `${projectMountRoot}/files`
} as const;

export type ProjectFileRecord = Prisma.ProductAssistantProjectFileGetPayload<{
  include: { file: true };
}>;

export type ProjectSkillRecord = Prisma.ProductAssistantProjectSkillGetPayload<{
  include: { skill: true };
}>;

export type ProjectContext = {
  project: ProductAssistantProject;
  files: ProjectFileRecord[];
  skills: ProjectSkillRecord[];
};

export type ProjectFileEntry = {
  id: string;
  path: string;
  name: string;
  kind: 'text' | 'image';
  mediaType: string;
  size: number;
};
