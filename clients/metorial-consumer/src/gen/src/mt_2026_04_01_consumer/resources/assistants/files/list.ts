import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AssistantsFilesListOutput = {
  items: {
    object: 'assistant.file';
    id: string;
    assistantId: string;
    area: 'workspace' | 'memories';
    path: string;
    byteSize: number;
    content: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
  pagination: { hasMoreBefore: boolean; hasMoreAfter: boolean };
};

export let mapAssistantsFilesListOutput =
  /* @__PURE__ */ createMapper<AssistantsFilesListOutput>(
    [7, [1, ['assistant_id', 'byte_size', 'created_at', 'updated_at']]],
    1
  );

export type AssistantsFilesListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & { area?: 'workspace' | 'memories' | undefined };

export let mapAssistantsFilesListQuery =
  /* @__PURE__ */ createMapper<AssistantsFilesListQuery>(0);
