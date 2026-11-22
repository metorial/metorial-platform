import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let assistantMessageFeedbackAuditResource = resource({
  name: 'assistant_message_feedback',
  payload: v.typedAny<{
    id: string;
    messageId: string;
    conversationId: string;
    assistantId: string;
    rating: 'positive' | 'negative';
    reasons: string[];
    commentByteSize: number;
  }>('assistant_message_feedback'),
  presenter: undefined,
  actions: {
    update: true,
    delete: true
  }
});
