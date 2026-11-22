import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let assistantConversationAttachmentAuditResource = resource({
  name: 'assistant_conversation_attachment',
  payload: v.typedAny<{
    conversationId: string;
    attachmentId: string;
    fileId: string;
    name: string;
    kind: 'text' | 'image';
    mediaType: string;
    byteSize: number;
  }>('assistant_conversation_attachment'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});
