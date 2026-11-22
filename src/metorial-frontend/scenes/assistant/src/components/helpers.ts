import type {
  AssistantConversationMessage,
  AssistantLiveState,
  AssistantLiveStateItem
} from '@metorial/state';
import type { AssistantTranscriptEntry } from './types';

let getPersistedMessageItems = (
  message: AssistantConversationMessage
): AssistantLiveStateItem[] => {
  return Array.isArray((message as any).items)
    ? ((message as any).items as AssistantLiveStateItem[])
    : [];
};

export let getMessageItem = (
  message: AssistantConversationMessage
): Extract<AssistantLiveStateItem, { type: 'message' }> | null => {
  let messageItem = getPersistedMessageItems(message).find(item => item.type == 'message');

  if (messageItem?.type == 'message') {
    return messageItem as any;
  }

  return null;
};

export let getMessageText = (message: AssistantConversationMessage) => {
  let messageItem = getMessageItem(message);
  if (!messageItem) return '';

  return messageItem.message.parts
    .flatMap(part => {
      if (part.type == 'text') return [part.text];
      if (part.type == 'attachment') return [];
      return [part.filename ?? `${part.mediaType} attachment`];
    })
    .join('\n\n')
    .trim();
};

export type MessageAttachmentSummary = {
  id: string;
  name: string;
  mediaType: string;
  kind: 'text' | 'image';
  size: number;
};

export let getMessageAttachments = (
  message: AssistantConversationMessage
): MessageAttachmentSummary[] => {
  let messageItem = getMessageItem(message);
  if (!messageItem) return [];

  return messageItem.message.parts.flatMap(part =>
    part.type == 'attachment'
      ? [
          {
            id: part.attachmentId,
            name: part.name,
            mediaType: part.mediaType,
            kind: part.kind,
            size: part.size
          }
        ]
      : []
  );
};

export let getTranscriptEntries = (
  messages: AssistantConversationMessage[],
  liveState?: AssistantLiveState | null
): AssistantTranscriptEntry[] => {
  let entries: AssistantTranscriptEntry[] = [];
  let persistedItemIds = new Set<string>();

  for (let message of messages) {
    for (let item of getPersistedMessageItems(message)) {
      persistedItemIds.add(item.id);

      entries.push({
        id: item.id,
        source: 'persisted',
        item: item as any,
        message
      });
    }
  }

  for (let item of liveState?.items ?? []) {
    if (persistedItemIds.has(item.id)) continue;

    entries.push({
      id: item.id,
      source: 'live',
      item
    });
  }

  return entries;
};

export let hasOpenApprovals = (messages: AssistantConversationMessage[]) => {
  return messages.some(message =>
    getPersistedMessageItems(message).some(
      item =>
        item.type == 'tool' &&
        item.calls.some(
          call =>
            call.status == 'waiting_for_user' && !!call.approval && !call.approval.decision
        )
    )
  );
};
