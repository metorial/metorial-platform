import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ProjectsFilesDeleteOutput = {
  object: 'assistant.project_file';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapProjectsFilesDeleteOutput =
  /* @__PURE__ */ mapObject<ProjectsFilesDeleteOutput>(
    ['media_type', 'created_at'],
    1
  );
