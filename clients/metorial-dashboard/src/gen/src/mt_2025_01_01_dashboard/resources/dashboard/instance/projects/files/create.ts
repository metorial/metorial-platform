import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsFilesCreateOutput = {
  object: 'assistant.project_file';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapDashboardInstanceProjectsFilesCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsFilesCreateOutput>(
    ['media_type', 'created_at'],
    1
  );

export type DashboardInstanceProjectsFilesCreateBody = { fileId: string };

export let mapDashboardInstanceProjectsFilesCreateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsFilesCreateBody>([
    'file_id'
  ]);
