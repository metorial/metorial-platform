import type { AssistantConversationMessage } from '@metorial/state';
import { describe, expect, it } from 'vitest';
import { getMessageAttachments, getMessageText } from './helpers';

let messageWithParts = (parts: any[]) =>
  ({
    id: 'msg_1',
    type: 'user',
    items: [
      { id: 'item_1', type: 'message', status: 'completed', message: { role: 'user', parts } }
    ]
  }) as unknown as AssistantConversationMessage;

let imagePart = {
  type: 'attachment',
  attachmentId: 'att_1',
  name: 'screenshot.png',
  mediaType: 'image/png',
  kind: 'image',
  size: 2048
};

let textPart = {
  type: 'attachment',
  attachmentId: 'att_2',
  name: 'notes.md',
  mediaType: 'text/markdown',
  kind: 'text',
  size: 120
};

describe('message attachment helpers', () => {
  it('extracts attachment summaries from a user message', () => {
    let message = messageWithParts([
      { type: 'text', text: 'Look at this' },
      imagePart,
      textPart
    ]);

    expect(getMessageAttachments(message)).toEqual([
      {
        id: 'att_1',
        name: 'screenshot.png',
        mediaType: 'image/png',
        kind: 'image',
        size: 2048
      },
      { id: 'att_2', name: 'notes.md', mediaType: 'text/markdown', kind: 'text', size: 120 }
    ]);
  });

  it('returns no attachments for text-only and non-message items', () => {
    expect(getMessageAttachments(messageWithParts([{ type: 'text', text: 'hi' }]))).toEqual(
      []
    );
    expect(
      getMessageAttachments({
        id: 'x',
        type: 'user',
        items: []
      } as unknown as AssistantConversationMessage)
    ).toEqual([]);
  });

  it('keeps attachments out of the message text', () => {
    let message = messageWithParts([{ type: 'text', text: 'Look at this' }, imagePart]);

    expect(getMessageText(message)).toBe('Look at this');
  });

  it('gives an empty text for attachment-only messages', () => {
    expect(getMessageText(messageWithParts([imagePart, textPart]))).toBe('');
  });
});
