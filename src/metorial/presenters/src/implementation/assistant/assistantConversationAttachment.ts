import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantConversationAttachmentType } from '../../types';

export let v1AssistantConversationAttachmentPresenter = Presenter.create(
  assistantConversationAttachmentType
)
  .presenter(async ({ conversationAttachment, content }) => ({
    object: 'assistant.conversation_attachment' as const,
    id: conversationAttachment.id,
    kind: conversationAttachment.kind,
    name: conversationAttachment.name,
    media_type: conversationAttachment.mediaType,
    size: conversationAttachment.byteSize,
    ...(content ? { content } : {}),
    created_at: conversationAttachment.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.conversation_attachment'),
      id: v.string({ description: 'The id of the attachment' }),
      kind: v.enumOf(['text', 'image'], {
        description: 'Whether the attachment is a text file or an image'
      }),
      name: v.string({
        description: 'The name of the attachment, unique within the conversation'
      }),
      media_type: v.string({ description: 'The media type of the attachment' }),
      size: v.number({ description: 'The size of the attachment in bytes' }),
      content: v.optional(
        v.object(
          {
            encoding: v.enumOf(['utf-8', 'base64'], {
              description: 'How the data is encoded. Text is utf-8, images are base64'
            }),
            data: v.string({ description: 'The content of the attachment' })
          },
          {
            description:
              'The content of the attachment. Only returned when getting one attachment'
          }
        )
      ),
      created_at: v.date({ description: 'When the attachment was added to the conversation' })
    })
  )
  .build();
