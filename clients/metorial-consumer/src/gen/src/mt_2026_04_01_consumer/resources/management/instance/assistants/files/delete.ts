import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantsFilesDeleteOutput = {
  object: 'assistant.file';
  id: string;
  assistantId: string;
  area: 'workspace' | 'memories';
  path: string;
  byteSize: number;
  content: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceAssistantsFilesDeleteOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantsFilesDeleteOutput>(
    ['assistant_id', 'byte_size', 'created_at', 'updated_at'],
    1
  );
