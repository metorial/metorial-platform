import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import type { Scope } from '@metorial/module-access';
import { productAssistantQueueService } from '@metorial/module-product-assistant';
import { assistantQueuedMessagePresenter } from '@metorial/presenters';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import {
  assistantConversationGroup,
  assistantWritableConversationGroup,
  getAssistantAccess,
  getAssistantScope
} from './context';

let readScopes: Scope[] = [
  'instance.assistant.conversation:read',
  'consumer#instance.assistant.conversation:read'
];

let writeScopes: Scope[] = [
  'instance.assistant.conversation:write',
  'consumer#instance.assistant.conversation:write'
];

let queuedMessagePartSchema = v.union([
  v.object({
    type: v.literal('text'),
    text: v.string({ description: 'The text of the message.' })
  }),
  v.object({
    type: v.literal('file'),
    data: v.string({ description: 'The file content, encoded as described by `encoding`.' }),
    encoding: v.enumOf(['utf-8', 'base64']),
    media_type: v.string({ description: 'The media type of the file.' }),
    filename: v.optional(v.string({ description: 'The name of the file.' }))
  }),
  v.object({
    type: v.literal('attachment'),
    attachment_id: v.string({
      description: 'The id of an attachment registered on this conversation'
    })
  })
]);

let messageSchema = v.object(
  {
    parts: v.array(queuedMessagePartSchema)
  },
  { description: 'The message to send when the assistant is free.' }
);

let normalizePart = (part: {
  type: 'text' | 'file' | 'attachment';
  text?: string;
  data?: string;
  encoding?: 'utf-8' | 'base64';
  media_type?: string;
  filename?: string;
  attachment_id?: string;
}) => {
  if (part.type == 'text') return { type: 'text' as const, text: part.text ?? '' };

  if (part.type == 'attachment') {
    return { type: 'attachment' as const, attachmentId: part.attachment_id ?? '' };
  }

  return {
    type: 'file' as const,
    data: part.data ?? '',
    encoding: part.encoding ?? 'base64',
    mediaType: part.media_type ?? 'application/octet-stream',
    filename: part.filename
  };
};

let queuedMessageGroup = assistantConversationGroup.use(async ctx => ({
  assistantQueuedMessageId: requireParam(ctx.params, 'assistantQueuedMessageId')
}));

export let assistantQueueHandlers = {
  listQueuedMessages: assistantConversationGroup
    .get(
      instancePath('conversations/:assistantConversationId/queue', 'conversations.queue.list'),
      {
        name: 'List queued messages',
        description:
          'List the messages you queued in a conversation. They are sent in order once the assistant is free.'
      }
    )
    .use(checkAccess({ possibleScopes: readScopes }))
    .use(requireConsumerTokenForPublishableKey())
    .outputList(assistantQueuedMessagePresenter)
    .do(async ctx => {
      let queuedMessages = await productAssistantQueueService.listQueuedMessages({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation
      });

      return Paginator.present(
        {
          items: queuedMessages,
          pagination: { hasNextPage: false, hasPreviousPage: false }
        },
        assistantQueuedMessage =>
          assistantQueuedMessagePresenter.present({ assistantQueuedMessage })
      );
    }),

  createQueuedMessage: assistantWritableConversationGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/queue',
        'conversations.queue.create'
      ),
      {
        name: 'Queue message',
        description:
          'Queue a message while the assistant is busy. It is sent right away if the assistant is free.'
      }
    )
    .use(checkAccess({ possibleScopes: writeScopes }))
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        message: messageSchema,
        model_id: v.optional(v.string({ description: 'The model to use for the reply.' })),
        context: v.optional(
          v.record(v.any(), {
            description:
              'Assistant-specific request context sent along with the message, validated by the assistant implementation.'
          })
        )
      })
    )
    .output(assistantQueuedMessagePresenter)
    .do(async ctx => {
      let assistantQueuedMessage = await productAssistantQueueService.createQueuedMessage({
        ...getAssistantScope(ctx),
        access: await getAssistantAccess(ctx),
        conversation: ctx.assistantConversation,
        input: {
          message: { parts: ctx.body.message.parts.map(normalizePart) },
          modelId: ctx.body.model_id,
          context: ctx.body.context
        }
      });

      return assistantQueuedMessagePresenter.present({ assistantQueuedMessage });
    }),

  updateQueuedMessage: queuedMessageGroup
    .patch(
      instancePath(
        'conversations/:assistantConversationId/queue/:assistantQueuedMessageId',
        'conversations.queue.update'
      ),
      {
        name: 'Update queued message',
        description: 'Edit a message you queued before it is sent.'
      }
    )
    .use(checkAccess({ possibleScopes: writeScopes }))
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        message: v.optional(messageSchema),
        model_id: v.optional(v.string({ description: 'The model to use for the reply.' }))
      })
    )
    .output(assistantQueuedMessagePresenter)
    .do(async ctx => {
      let assistantQueuedMessage = await productAssistantQueueService.updateQueuedMessage({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        queuedMessageId: ctx.assistantQueuedMessageId,
        input: {
          message: ctx.body.message
            ? { parts: ctx.body.message.parts.map(normalizePart) }
            : undefined,
          modelId: ctx.body.model_id
        }
      });

      return assistantQueuedMessagePresenter.present({ assistantQueuedMessage });
    }),

  deleteQueuedMessage: queuedMessageGroup
    .delete(
      instancePath(
        'conversations/:assistantConversationId/queue/:assistantQueuedMessageId',
        'conversations.queue.delete'
      ),
      {
        name: 'Remove queued message',
        description: 'Remove a message from the queue.'
      }
    )
    .use(checkAccess({ possibleScopes: writeScopes }))
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantQueuedMessagePresenter)
    .do(async ctx => {
      let assistantQueuedMessage = await productAssistantQueueService.deleteQueuedMessage({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        queuedMessageId: ctx.assistantQueuedMessageId
      });

      return assistantQueuedMessagePresenter.present({ assistantQueuedMessage });
    }),

  sendQueuedMessageNow: queuedMessageGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/queue/:assistantQueuedMessageId/send-now',
        'conversations.queue.send_now'
      ),
      {
        name: 'Send queued message now',
        description:
          'Move a queued message to the front and send it, stopping the current response or dismissing a pending question.'
      }
    )
    .use(checkAccess({ possibleScopes: writeScopes }))
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantQueuedMessagePresenter)
    .do(async ctx => {
      let assistantQueuedMessage = await productAssistantQueueService.sendQueuedMessageNow({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        queuedMessageId: ctx.assistantQueuedMessageId
      });

      return assistantQueuedMessagePresenter.present({ assistantQueuedMessage });
    })
};
