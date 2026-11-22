import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { assistantMessageType } from '../../types';
import {
  documentParticipantActorSchema,
  presentDocumentParticipantActor
} from '../files/documentParticipant';
import { assistantModelSchema, presentAssistantModel } from './assistant';

let presentRequestContext = (input: unknown) => {
  if (!input || typeof input != 'object') return null;

  let { mode, requestedMode, canWrite } = input as {
    mode?: unknown;
    requestedMode?: unknown;
    canWrite?: unknown;
  };
  if (typeof mode != 'string') return null;

  return {
    mode,
    requested_mode: typeof requestedMode == 'string' ? requestedMode : mode,
    can_write: canWrite === true
  };
};

let presentItems = (items: Record<string, any>[]) =>
  items.map(item => {
    if (item.type != 'message' || !Array.isArray(item.message?.parts)) return item;

    return {
      ...item,
      message: {
        ...item.message,
        parts: item.message.parts.map((part: Record<string, any>) =>
          part.type == 'attachment'
            ? {
                type: 'attachment',
                attachment_id: part.attachmentId,
                name: part.name,
                media_type: part.mediaType,
                kind: part.kind,
                size: part.size
              }
            : part
        )
      }
    };
  });

let runStatuses = [
  'pending',
  'running',
  'waiting_for_user',
  'completed',
  'cancelled',
  'failed'
] as const;

let feedbackReasons = [
  'incorrect',
  'ignored_instructions',
  'missed_context',
  'too_long',
  'too_slow'
] as const;

export let assistantMessageFeedbackSchema = v.object({
  object: v.literal('assistant.message.feedback'),
  id: v.string(),
  rating: v.enumOf(['positive', 'negative']),
  reasons: v.array(v.enumOf([...feedbackReasons])),
  comment: v.nullable(v.string()),
  created_at: v.date(),
  updated_at: v.date()
});

export let presentAssistantMessageFeedback = (feedback: {
  id: string;
  rating: 'positive' | 'negative';
  reasons: (typeof feedbackReasons)[number][];
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  object: 'assistant.message.feedback' as const,
  id: feedback.id,
  rating: feedback.rating,
  reasons: feedback.reasons,
  comment: feedback.comment,
  created_at: feedback.createdAt,
  updated_at: feedback.updatedAt
});

export let v1AssistantMessagePresenter = Presenter.create(assistantMessageType)
  .presenter(async ({ assistantConversationItem }, opts) => {
    let message = assistantConversationItem.message;
    if (!message.request) {
      throw new Error(`Assistant message ${message.id} is missing a request`);
    }

    let runMetadata = message.run?.metadata;
    let latestRequest = message.childRequests[0] ?? message.request;

    return {
      object: 'assistant.message' as const,
      id: message.id,
      conversation_item_id: assistantConversationItem.id,
      type: message.type,
      status: message.status,
      assistant_id: message.assistant?.id ?? null,
      parent_message_id: message.parentMessage?.id ?? null,
      model: message.model ? presentAssistantModel(message.model) : null,

      request: {
        object: 'assistant.request' as const,
        id: message.request.id,
        status: message.request.status,
        actor: message.request.resourceActor
          ? await presentDocumentParticipantActor(message.request.resourceActor, opts)
          : null,
        context: presentRequestContext(message.request.input),
        created_at: message.request.createdAt,
        updated_at: message.request.updatedAt
      },

      latest_request: {
        object: 'assistant.request' as const,
        id: latestRequest.id,
        status: latestRequest.status,
        created_at: latestRequest.createdAt,
        updated_at: latestRequest.updatedAt
      },

      run: message.run
        ? {
            object: 'assistant.run' as const,
            id: message.run.id,
            status: message.run.status,
            started_at: runMetadata?.startedAt ? new Date(runMetadata.startedAt) : null,
            completed_at: runMetadata?.completedAt ? new Date(runMetadata.completedAt) : null,
            failed_at: runMetadata?.failedAt ? new Date(runMetadata.failedAt) : null,
            cancelled_at: runMetadata?.cancelledAt ? new Date(runMetadata.cancelledAt) : null,
            duration_ms: runMetadata?.durationMs ?? null,
            active_duration_ms: runMetadata?.activeDurationMs ?? null,
            error: runMetadata?.error ? { message: runMetadata.error.message } : null
          }
        : null,

      my_feedback: assistantConversationItem.myFeedback
        ? presentAssistantMessageFeedback(assistantConversationItem.myFeedback)
        : null,

      items: presentItems(message.state.items as Record<string, any>[]),
      created_at: message.createdAt
    };
  })
  .schema(
    v.object({
      object: v.literal('assistant.message'),
      id: v.string(),
      conversation_item_id: v.string(),
      type: v.enumOf(['root', 'user', 'assistant']),
      status: v.enumOf(['pending', 'waiting_for_user', 'completed', 'failed', 'cancelled']),
      assistant_id: v.nullable(v.string()),
      parent_message_id: v.nullable(v.string()),
      model: v.nullable(assistantModelSchema),

      request: v.object({
        object: v.literal('assistant.request'),
        id: v.string(),
        status: v.enumOf(['pending', 'waiting_for_user', 'completed', 'cancelled', 'failed']),
        actor: v.nullable(documentParticipantActorSchema),
        context: v.nullable(
          v.object({
            mode: v.string({
              description: 'The mode the assistant ran in after permission checks'
            }),
            requested_mode: v.string({ description: 'The mode requested by the client' }),
            can_write: v.boolean({
              description: 'Whether the assistant could change the underlying resource'
            })
          })
        ),
        created_at: v.date(),
        updated_at: v.date()
      }),

      latest_request: v.object({
        object: v.literal('assistant.request'),
        id: v.string(),
        status: v.enumOf(['pending', 'waiting_for_user', 'completed', 'cancelled', 'failed']),
        created_at: v.date(),
        updated_at: v.date()
      }),

      run: v.nullable(
        v.object({
          object: v.literal('assistant.run'),
          id: v.string(),
          status: v.enumOf([...runStatuses]),
          started_at: v.nullable(v.date()),
          completed_at: v.nullable(v.date()),
          failed_at: v.nullable(v.date()),
          cancelled_at: v.nullable(v.date()),
          duration_ms: v.nullable(v.number()),
          active_duration_ms: v.nullable(v.number()),
          error: v.nullable(v.object({ message: v.string() }))
        })
      ),

      my_feedback: v.nullable(assistantMessageFeedbackSchema),

      items: v.array(v.record(v.any())),
      created_at: v.date()
    })
  )
  .build();
