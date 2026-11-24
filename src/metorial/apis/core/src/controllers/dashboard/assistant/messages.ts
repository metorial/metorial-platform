import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import type { Scope } from '@metorial/module-access';
import {
  productAssistantApprovalService,
  productAssistantFeedbackService,
  productAssistantMessageService,
  productAssistantRequestService
} from '@metorial/module-product-assistant';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import { assistantMessagePresenter } from '@metorial/presenters';
import {
  assistantConversationGroup,
  assistantMessageGroup,
  assistantWritableConversationGroup,
  assistantWritableMessageGroup,
  getAssistantAccess,
  getAssistantScope
} from './context';

let assistantMessagePartSchema = v.union([
  v.object({
    type: v.literal('text'),
    text: v.string()
  }),
  v.object({
    type: v.literal('file'),
    data: v.string(),
    encoding: v.enumOf(['utf-8', 'base64']),
    media_type: v.string(),
    filename: v.optional(v.string())
  }),
  v.object({
    type: v.literal('attachment'),
    attachment_id: v.string({
      description: 'The id of an attachment registered on this conversation'
    })
  })
]);

let questionAnswerSchema = v.union([
  v.object({
    option_ids: v.array(v.string(), {
      description: 'The ids of the options the user picked.'
    }),
    other: v.optional(
      v.string({ description: 'A custom answer, if the question allows one.' })
    )
  }),
  v.object({
    skipped: v.boolean({ description: 'Set to true when the user skipped the question.' })
  })
]);

let writeScopes: Scope[] = [
  'instance.assistant.conversation:write',
  'consumer#instance.assistant.conversation:write'
];

export let assistantMessageHandlers = {
  listMessages: assistantConversationGroup
    .get(
      instancePath(
        'conversations/:assistantConversationId/messages',
        'conversations.messages.list'
      ),
      {
        name: 'List assistant messages',
        description: 'List messages in a specific assistant conversation.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:read',
          'consumer#instance.assistant.conversation:read'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantMessagePresenter)
    .do(async ctx => {
      let paginator = await productAssistantMessageService.listAssistantMessages({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, assistantConversationItem =>
        assistantMessagePresenter.present({ assistantConversationItem })
      );
    }),

  createMessage: assistantWritableConversationGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/messages',
        'conversations.messages.create'
      ),
      {
        name: 'Create assistant message',
        description: 'Create a user message and assistant request in a specific conversation.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:write',
          'consumer#instance.assistant.conversation:write'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        message: v.object({
          parts: v.array(assistantMessagePartSchema)
        }),
        parent_message_id: v.optional(v.string()),
        model_id: v.optional(v.string()),
        context: v.optional(
          v.record(v.any(), {
            description:
              'Assistant-specific request context, such as the editing mode, the frozen selection, or the target block. Validated by the assistant implementation.'
          })
        )
      })
    )
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let { item } = await productAssistantRequestService.createAssistantRequest({
        ...getAssistantScope(ctx),
        access: await getAssistantAccess(ctx),
        conversation: ctx.assistantConversation,
        input: {
          message: {
            parts: ctx.body.message.parts.map(part => {
              if (part.type == 'text') return { type: 'text' as const, text: part.text };

              if (part.type == 'attachment') {
                return { type: 'attachment' as const, attachmentId: part.attachment_id };
              }

              return {
                type: 'file' as const,
                filename: part.filename,
                mediaType: part.media_type,
                data: part.data,
                encoding: part.encoding
              };
            })
          },
          parentMessageId: ctx.body.parent_message_id,
          modelId: ctx.body.model_id,
          context: ctx.body.context
        }
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    }),

  getMessage: assistantMessageGroup
    .get(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId',
        'conversations.messages.get'
      ),
      {
        name: 'Get assistant message',
        description: 'Get a specific assistant message.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:read',
          'consumer#instance.assistant.conversation:read'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantMessagePresenter)
    .do(async ctx =>
      assistantMessagePresenter.present({
        assistantConversationItem: ctx.assistantConversationItem
      })
    ),

  respondToHandoffs: assistantWritableMessageGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId/handoff-responses',
        'conversations.messages.handoff_responses'
      ),
      {
        name: 'Respond to assistant handoffs',
        description: 'Submit one or more client handoff tool responses for a waiting message.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:write',
          'consumer#instance.assistant.conversation:write'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        responses: v.array(
          v.object({
            tool_call_id: v.string(),
            output: v.any()
          })
        )
      })
    )
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let item = await productAssistantRequestService.respondToAssistantHandoffs({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        input: {
          messageId: ctx.assistantConversationItem.message.id,
          responses: ctx.body.responses.map(response => ({
            toolCallId: response.tool_call_id,
            output: response.output
          }))
        }
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    }),

  respondToApprovals: assistantWritableMessageGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId/approvals',
        'conversations.messages.approvals'
      ),
      {
        name: 'Respond to assistant approvals',
        description:
          'Approve or deny one or more actions the assistant is waiting to take. Remembering a choice only applies to actions that change something, never to destructive ones.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:write',
          'consumer#instance.assistant.conversation:write'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        responses: v.array(
          v.object({
            tool_call_id: v.string(),
            decision: v.enumOf(['approve', 'deny']),
            reason: v.optional(v.string())
          })
        ),
        remember: v.optional(
          v.enumOf(['conversation', 'always'], {
            description:
              'Stop asking for approval of changes, either for the rest of this conversation or for all conversations with this assistant'
          })
        )
      })
    )
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let item = await productAssistantApprovalService.respond({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        item: ctx.assistantConversationItem,
        input: {
          responses: ctx.body.responses.map(response => ({
            toolCallId: response.tool_call_id,
            decision: response.decision,
            reason: response.reason
          })),
          remember: ctx.body.remember
        },
        auditScope: ctx.auditScope
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    }),

  answerQuestions: assistantWritableMessageGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId/question-answers',
        'conversations.messages.question_answers'
      ),
      {
        name: 'Answer assistant questions',
        description:
          'Answer the questions an assistant asked. The assistant continues once every question is answered or skipped.'
      }
    )
    .use(checkAccess({ possibleScopes: writeScopes }))
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        tool_call_id: v.optional(
          v.string({
            description:
              'The question tool call to answer. Defaults to the question that is waiting.'
          })
        ),
        answers: v.record(questionAnswerSchema, {
          description: 'Answers keyed by question id, for example `q1`.'
        })
      })
    )
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let item = await productAssistantRequestService.answerAssistantQuestions({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        input: {
          messageId: ctx.assistantConversationItem.message.id,
          toolCallId: ctx.body.tool_call_id,
          answers: Object.fromEntries(
            Object.entries(ctx.body.answers).map(([questionId, answer]) => [
              questionId,
              'skipped' in answer
                ? { skipped: true as const }
                : { optionIds: answer.option_ids, other: answer.other }
            ])
          )
        }
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    }),

  cancelMessage: assistantWritableMessageGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId/cancel',
        'conversations.messages.cancel'
      ),
      {
        name: 'Cancel assistant message',
        description:
          'Stop the assistant request that belongs to a message. Work the assistant already finished is kept.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:write',
          'consumer#instance.assistant.conversation:write'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let item = await productAssistantRequestService.cancelAssistantRequest({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        input: {
          messageId: ctx.assistantConversationItem.message.id
        }
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    }),

  regenerateMessage: assistantWritableMessageGroup
    .post(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId/regenerate',
        'conversations.messages.regenerate'
      ),
      {
        name: 'Regenerate assistant message',
        description:
          'Create a new reply to the same user message. Returns the user message, whose latest request tracks the new reply.'
      }
    )
    .use(checkAccess({ possibleScopes: writeScopes }))
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        model_id: v.optional(
          v.string({
            description: 'The model to use for the new reply. Defaults to the default model.'
          })
        )
      })
    )
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let { item } = await productAssistantRequestService.regenerateAssistantMessage({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        input: {
          messageId: ctx.assistantConversationItem.message.id,
          modelId: ctx.body.model_id
        }
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    }),

  setFeedback: assistantWritableMessageGroup
    .put(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId/feedback',
        'conversations.messages.feedback.set'
      ),
      {
        name: 'Set message feedback',
        description: 'Rate an assistant reply. Replaces any feedback you left before.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:read',
          'consumer#instance.assistant.conversation:read'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        rating: v.enumOf(['positive', 'negative'], {
          description: 'Whether the reply was helpful.'
        }),
        reasons: v.optional(
          v.array(
            v.enumOf([
              'incorrect',
              'ignored_instructions',
              'missed_context',
              'too_long',
              'too_slow'
            ]),
            { description: 'What went wrong. Only stored for negative ratings.' }
          )
        ),
        comment: v.optional(
          v.nullable(
            v.string({
              description: 'An optional comment.',
              modifiers: [v.maxLength(2000)]
            })
          )
        )
      })
    )
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let scope = getAssistantScope(ctx);

      await productAssistantFeedbackService.setFeedback({
        ...scope,
        conversation: ctx.assistantConversation,
        auditScope: ctx.auditScope,
        input: {
          messageId: ctx.assistantConversationItem.message.id,
          rating: ctx.body.rating,
          reasons: ctx.body.reasons,
          comment: ctx.body.comment
        }
      });

      let item = await productAssistantMessageService.getAssistantMessageById({
        ...scope,
        conversation: ctx.assistantConversation,
        messageId: ctx.assistantConversationItem.message.id
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    }),

  deleteFeedback: assistantWritableMessageGroup
    .delete(
      instancePath(
        'conversations/:assistantConversationId/messages/:assistantMessageId/feedback',
        'conversations.messages.feedback.delete'
      ),
      {
        name: 'Delete message feedback',
        description: 'Remove the feedback you left on an assistant reply.'
      }
    )
    .use(
      checkAccess({
        possibleScopes: [
          'instance.assistant.conversation:read',
          'consumer#instance.assistant.conversation:read'
        ]
      })
    )
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantMessagePresenter)
    .do(async ctx => {
      let scope = getAssistantScope(ctx);

      await productAssistantFeedbackService.deleteFeedback({
        ...scope,
        conversation: ctx.assistantConversation,
        auditScope: ctx.auditScope,
        input: {
          messageId: ctx.assistantConversationItem.message.id
        }
      });

      let item = await productAssistantMessageService.getAssistantMessageById({
        ...scope,
        conversation: ctx.assistantConversation,
        messageId: ctx.assistantConversationItem.message.id
      });

      return assistantMessagePresenter.present({
        assistantConversationItem: item
      });
    })
};
