import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantQueuedMessageType } from '../../types';
import { assistantModelSchema, presentAssistantModel } from './assistant';

let queuedMessagePartSchema = v.union([
  v.object({
    type: v.literal('text'),
    text: v.string()
  }),
  v.object({
    type: v.literal('file'),
    data: v.string(),
    encoding: v.enumOf(['utf-8', 'base64']),
    media_type: v.string(),
    filename: v.nullable(v.string())
  }),
  v.object({
    type: v.literal('attachment'),
    attachment_id: v.string()
  })
]);

export let v1AssistantQueuedMessagePresenter = Presenter.create(assistantQueuedMessageType)
  .presenter(async ({ assistantQueuedMessage }) => ({
    object: 'assistant.queued_message' as const,
    id: assistantQueuedMessage.id,
    conversation_id: assistantQueuedMessage.conversation.id,
    position: assistantQueuedMessage.position,
    model: assistantQueuedMessage.model
      ? presentAssistantModel(assistantQueuedMessage.model)
      : null,

    message: {
      parts: assistantQueuedMessage.parts.map(part => {
        if (part.type == 'text') return { type: 'text' as const, text: part.text };

        if (part.type == 'attachment') {
          return { type: 'attachment' as const, attachment_id: part.attachmentId };
        }

        return {
          type: 'file' as const,
          data: part.data,
          encoding: part.encoding,
          media_type: part.mediaType,
          filename: part.filename ?? null
        };
      })
    },

    created_at: assistantQueuedMessage.createdAt,
    updated_at: assistantQueuedMessage.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('assistant.queued_message'),
      id: v.string(),
      conversation_id: v.string(),
      position: v.number(),
      model: v.nullable(assistantModelSchema),

      message: v.object({
        parts: v.array(queuedMessagePartSchema)
      }),

      created_at: v.date(),
      updated_at: v.date()
    })
  )
  .build();
