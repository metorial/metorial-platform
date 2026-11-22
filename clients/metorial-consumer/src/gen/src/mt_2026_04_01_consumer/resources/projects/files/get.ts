import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ProjectsFilesGetOutput = {
  object: 'assistant.project_file';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapProjectsFilesGetOutput =
  /* @__PURE__ */ mapObject<ProjectsFilesGetOutput>(
    ['media_type', 'created_at'],
    1
  );
