import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantScopedFileType } from '../../types';

export let v1AssistantScopedFilePresenter = Presenter.create(assistantScopedFileType)
  .presenter(async ({ scopedFile, content }) => ({
    object: 'assistant.scoped_file' as const,
    id: scopedFile.id,
    area: scopedFile.area,
    path: scopedFile.path,
    size: scopedFile.byteSize,
    version: scopedFile.version,
    ...(content ? { content } : {}),
    created_at: scopedFile.createdAt,
    updated_at: scopedFile.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.scoped_file'),
      id: v.string({ description: 'The id of the file' }),
      area: v.enumOf(
        [
          'personal_memories',
          'conversation_workspace',
          'project_workspace',
          'project_memories'
        ],
        { description: 'The area of the assistant workspace the file lives in' }
      ),
      path: v.string({ description: 'The path of the file within its area' }),
      size: v.number({ description: 'The size of the file in bytes' }),
      version: v.number({
        description: 'The version of the file, incremented on every write'
      }),
      content: v.optional(
        v.object(
          {
            encoding: v.enumOf(['utf-8', 'base64'], {
              description: 'How the data is encoded. Text is utf-8, binary content is base64'
            }),
            data: v.string({ description: 'The content of the file' })
          },
          { description: 'The content of the file. Only returned when getting one file' }
        )
      ),
      created_at: v.date({ description: 'When the file was created' }),
      updated_at: v.date({ description: 'When the file was last written' })
    })
  )
  .build();
