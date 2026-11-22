import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ProjectsFilesCreateOutput = {
  object: 'assistant.project_file';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapProjectsFilesCreateOutput =
  /* @__PURE__ */ mapObject<ProjectsFilesCreateOutput>(
    ['media_type', 'created_at'],
    1
  );

export type ProjectsFilesCreateBody = { fileId: string };

export let mapProjectsFilesCreateBody =
  /* @__PURE__ */ mapObject<ProjectsFilesCreateBody>(['file_id']);
