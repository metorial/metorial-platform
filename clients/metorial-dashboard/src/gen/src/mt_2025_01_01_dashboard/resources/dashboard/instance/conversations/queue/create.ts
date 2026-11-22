import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceConversationsQueueCreateOutput = {
  object: 'assistant.queued_message';
  id: string;
  conversationId: string;
  position: number;
  model: {
    object: 'assistant.model';
    id: string;
    slug: string;
    name: string;
    contextWindow: number;
    provider: {
      object: 'assistant.model_provider';
      id: string;
      slug: string;
      name: string;
      imageUrl: string;
    };
  } | null;
  message: {
    parts: (
      | { type: 'text'; text: string }
      | {
          type: 'file';
          data: string;
          encoding: 'utf-8' | 'base64';
          mediaType: string;
          filename: string | null;
        }
      | { type: 'attachment'; attachmentId: string }
    )[];
  };
  createdAt: Date;
  updatedAt: Date;
};

export let mapDashboardInstanceConversationsQueueCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsQueueCreateOutput>(
    [
      'conversation_id',
      [
        'model',
        0,
        [1, ['context_window', ['provider', 0, [1, ['image_url']]]]]
      ],
      [
        'message',
        0,
        [
          1,
          [['parts', 0, [2, [3, [[0, [1, ['media_type', 'attachment_id']]]]]]]]
        ]
      ],
      'created_at',
      'updated_at'
    ],
    1
  );

export type DashboardInstanceConversationsQueueCreateBody = {
  message: {
    parts: (
      | { type: 'text'; text: string }
      | {
          type: 'file';
          data: string;
          encoding: 'utf-8' | 'base64';
          mediaType: string;
          filename?: string | undefined;
        }
      | { type: 'attachment'; attachmentId: string }
    )[];
  };
  modelId?: string | undefined;
  context?: Record<string, any> | undefined;
};

export let mapDashboardInstanceConversationsQueueCreateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsQueueCreateBody>([
    [
      'message',
      0,
      [1, [['parts', 0, [2, [3, [[0, [1, ['media_type', 'attachment_id']]]]]]]]]
    ],
    'model_id'
  ]);
