import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantFileType } from '../../types';

let textDecoder = new TextDecoder();

export let v1AssistantFilePresenter = Presenter.create(assistantFileType)
  .presenter(async ({ assistant, file }) => ({
    object: 'assistant.file' as const,
    id: file.id,
    assistant_id: assistant.id,
    area: file.area,
    path: file.path,
    byte_size: file.byteSize,
    content: file.content ? textDecoder.decode(file.content) : null,
    created_at: file.createdAt,
    updated_at: file.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.file'),
      id: v.string(),
      assistant_id: v.string(),
      area: v.enumOf(['workspace', 'memories']),
      path: v.string(),
      byte_size: v.number(),
      content: v.nullable(
        v.string({ description: 'The file text. Only included when getting a single file' })
      ),
      created_at: v.date(),
      updated_at: v.date()
    })
  )
  .build();
