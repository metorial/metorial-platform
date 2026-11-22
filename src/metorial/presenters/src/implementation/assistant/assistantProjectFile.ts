import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantProjectFileType } from '../../types';

export let v1AssistantProjectFilePresenter = Presenter.create(assistantProjectFileType)
  .presenter(async ({ projectFile, content }) => ({
    object: 'assistant.project_file' as const,
    id: projectFile.id,
    kind: projectFile.kind,
    name: projectFile.name,
    media_type: projectFile.mediaType,
    size: projectFile.byteSize,
    ...(content ? { content } : {}),
    created_at: projectFile.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.project_file'),
      id: v.string({ description: 'The id of the project file' }),
      kind: v.enumOf(['text', 'image'], {
        description: 'Whether the file is a text file or an image'
      }),
      name: v.string({ description: 'The name of the file, unique within the project' }),
      media_type: v.string({ description: 'The media type of the file' }),
      size: v.number({ description: 'The size of the file in bytes' }),
      content: v.optional(
        v.object(
          {
            encoding: v.enumOf(['utf-8', 'base64'], {
              description: 'How the data is encoded. Text is utf-8, images are base64'
            }),
            data: v.string({ description: 'The content of the file' })
          },
          { description: 'The content of the file. Only returned when getting one file' }
        )
      ),
      created_at: v.date({ description: 'When the file was added to the project' })
    })
  )
  .build();
