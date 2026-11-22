import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  conversationAttachment: vi.fn(),
  projectFile: vi.fn(),
  loadAttachmentContent: vi.fn()
}));

vi.mock('@metorial/db', () => ({
  db: {
    productAssistantConversationAttachment: { findFirst: mocks.conversationAttachment },
    productAssistantProjectFile: { findFirst: mocks.projectFile }
  }
}));
vi.mock('./content', () => ({ loadAttachmentContent: mocks.loadAttachmentContent }));

import { createAttachmentContentLoader } from './hydrate';

describe('createAttachmentContentLoader', () => {
  beforeEach(() => {
    mocks.conversationAttachment.mockReset();
    mocks.projectFile.mockReset();
    mocks.loadAttachmentContent.mockReset();
    mocks.loadAttachmentContent.mockResolvedValue({ kind: 'text', text: 'content' });
  });

  it('prefers a conversation attachment', async () => {
    mocks.conversationAttachment.mockResolvedValue({ id: 'a1' });

    let loader = createAttachmentContentLoader({ oid: 4n });
    expect((await loader(['a1'])).get('a1')).toEqual({ kind: 'text', text: 'content' });
    expect(mocks.projectFile).not.toHaveBeenCalled();
    expect(mocks.conversationAttachment.mock.calls[0]![0].where).toEqual({
      id: 'a1',
      conversationOid: 4n
    });
  });

  it('falls back to a file of the active project the conversation belongs to', async () => {
    mocks.conversationAttachment.mockResolvedValue(null);
    mocks.projectFile.mockResolvedValue({ id: 'p1' });

    let loader = createAttachmentContentLoader({ oid: 4n });
    expect((await loader(['p1'])).get('p1')).toEqual({ kind: 'text', text: 'content' });
    expect(mocks.projectFile.mock.calls[0]![0].where).toEqual({
      id: 'p1',
      assistantProject: { status: 'active', conversations: { some: { oid: 4n } } }
    });
  });

  it('returns null for ids that exist nowhere or fail to load', async () => {
    mocks.conversationAttachment.mockResolvedValue(null);
    mocks.projectFile.mockResolvedValue(null);

    let loader = createAttachmentContentLoader({ oid: 4n });
    expect((await loader(['gone'])).get('gone')).toBeNull();

    mocks.conversationAttachment.mockResolvedValue({ id: 'bad' });
    mocks.loadAttachmentContent.mockRejectedValue(new Error('storage down'));
    expect((await loader(['bad'])).get('bad')).toBeNull();
  });
});
