import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceProjectsFilesCreateOutput = {
  object: 'assistant.project_file';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapManagementInstanceProjectsFilesCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceProjectsFilesCreateOutput>(
    ['media_type', 'created_at'],
    1
  );

export type ManagementInstanceProjectsFilesCreateBody = { fileId: string };

export let mapManagementInstanceProjectsFilesCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceProjectsFilesCreateBody>([
    'file_id'
  ]);
