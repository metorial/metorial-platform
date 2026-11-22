import { describe, expect, it } from 'vitest';
import {
  composerAttachmentsReducer,
  createComposerAttachment,
  hasAttachmentErrors,
  hasBusyAttachments,
  isAttachmentSettled,
  registerPendingAttachments,
  runAttachmentUpload,
  type ComposerAttachment,
  type ComposerAttachmentAction,
  type RegisteredAttachment,
  type StepResult
} from './attachmentUploads';

let registeredFor = (id: string): RegisteredAttachment => ({
  id,
  name: 'notes.md',
  mediaType: 'text/markdown',
  kind: 'text',
  size: 10
});

let makeItem = (localId: string) =>
  createComposerAttachment({ localId, name: 'notes.md', size: 10, kind: 'text' });

let collect = (initial: ComposerAttachment[]) => {
  let state = initial;
  return {
    dispatch: (action: ComposerAttachmentAction) => {
      state = composerAttachmentsReducer(state, action);
    },
    get state() {
      return state;
    }
  };
};

describe('composer attachment reducer', () => {
  it('adds attachments in the uploading state', () => {
    let state = composerAttachmentsReducer([], { type: 'add', items: [makeItem('a')] });

    expect(state).toHaveLength(1);
    expect(state[0]).toMatchObject({ localId: 'a', status: 'uploading', progress: 0 });
    expect(hasBusyAttachments(state)).toBe(true);
  });

  it('tracks progress clamped between 0 and 1', () => {
    let state = composerAttachmentsReducer([makeItem('a')], {
      type: 'progress',
      localId: 'a',
      progress: 0.4
    });
    expect(state[0].progress).toBe(0.4);

    state = composerAttachmentsReducer(state, { type: 'progress', localId: 'a', progress: 3 });
    expect(state[0].progress).toBe(1);
  });

  it('moves through uploaded, registering and ready', () => {
    let state = [makeItem('a')];
    state = composerAttachmentsReducer(state, {
      type: 'uploaded',
      localId: 'a',
      fileId: 'f1'
    });
    expect(state[0]).toMatchObject({ status: 'uploaded', fileId: 'f1' });
    expect(isAttachmentSettled(state[0])).toBe(true);

    state = composerAttachmentsReducer(state, { type: 'registering', localId: 'a' });
    expect(state[0].status).toBe('registering');
    expect(isAttachmentSettled(state[0])).toBe(false);

    state = composerAttachmentsReducer(state, {
      type: 'ready',
      localId: 'a',
      registered: registeredFor('att_1')
    });
    expect(state[0]).toMatchObject({ status: 'ready', registered: { id: 'att_1' } });
    expect(isAttachmentSettled(state[0])).toBe(true);
  });

  it('records failures and clears the error on retry', () => {
    let state = composerAttachmentsReducer([makeItem('a')], {
      type: 'failed',
      localId: 'a',
      error: 'boom'
    });
    expect(state[0]).toMatchObject({ status: 'error', error: 'boom' });
    expect(hasAttachmentErrors(state)).toBe(true);

    state = composerAttachmentsReducer(state, { type: 'registering', localId: 'a' });
    expect(state[0].error).toBeUndefined();
  });

  it('removes a single attachment and clears all', () => {
    let state = composerAttachmentsReducer([], {
      type: 'add',
      items: [makeItem('a'), makeItem('b')]
    });

    state = composerAttachmentsReducer(state, { type: 'remove', localId: 'a' });
    expect(state.map(item => item.localId)).toEqual(['b']);

    state = composerAttachmentsReducer(state, { type: 'clear' });
    expect(state).toEqual([]);
  });
});

describe('runAttachmentUpload', () => {
  it('uploads and registers when a conversation exists', async () => {
    let store = collect([makeItem('a')]);
    let registerCalls: [string, string][] = [];

    await runAttachmentUpload({
      localId: 'a',
      conversationId: 'conv_1',
      upload: async onProgress => {
        onProgress(0.5);
        return { ok: true, value: { fileId: 'file_1' } };
      },
      register: async (fileId, conversationId) => {
        registerCalls.push([fileId, conversationId]);
        return { ok: true, value: registeredFor('att_1') };
      },
      dispatch: store.dispatch
    });

    expect(registerCalls).toEqual([['file_1', 'conv_1']]);
    expect(store.state[0]).toMatchObject({
      status: 'ready',
      fileId: 'file_1',
      registered: { id: 'att_1' }
    });
  });

  it('stops at uploaded when there is no conversation yet', async () => {
    let store = collect([makeItem('a')]);
    let registered = false;

    await runAttachmentUpload({
      localId: 'a',
      conversationId: null,
      upload: async () => ({ ok: true, value: { fileId: 'file_1' } }),
      register: async () => {
        registered = true;
        return { ok: true, value: registeredFor('att_1') };
      },
      dispatch: store.dispatch
    });

    expect(registered).toBe(false);
    expect(store.state[0]).toMatchObject({ status: 'uploaded', fileId: 'file_1' });
  });

  it('marks the attachment failed when the upload fails and skips registration', async () => {
    let store = collect([makeItem('a')]);
    let registered = false;

    await runAttachmentUpload({
      localId: 'a',
      conversationId: 'conv_1',
      upload: async (): Promise<StepResult<{ fileId: string }>> => ({
        ok: false,
        message: 'Upload failed'
      }),
      register: async () => {
        registered = true;
        return { ok: true, value: registeredFor('att_1') };
      },
      dispatch: store.dispatch
    });

    expect(registered).toBe(false);
    expect(store.state[0]).toMatchObject({ status: 'error', error: 'Upload failed' });
  });

  it('marks the attachment failed when registration fails but keeps the file id', async () => {
    let store = collect([makeItem('a')]);

    await runAttachmentUpload({
      localId: 'a',
      conversationId: 'conv_1',
      upload: async () => ({ ok: true, value: { fileId: 'file_1' } }),
      register: async () => ({ ok: false, message: 'Unsupported file' }),
      dispatch: store.dispatch
    });

    expect(store.state[0]).toMatchObject({
      status: 'error',
      error: 'Unsupported file',
      fileId: 'file_1'
    });
  });
});

describe('registerPendingAttachments', () => {
  let uploaded = (localId: string, fileId: string): ComposerAttachment => ({
    ...makeItem(localId),
    status: 'uploaded',
    progress: 1,
    fileId
  });

  it('registers uploaded items and passes ready ones through', async () => {
    let ready: ComposerAttachment = {
      ...makeItem('a'),
      status: 'ready',
      progress: 1,
      registered: registeredFor('att_existing')
    };
    let items = [ready, uploaded('b', 'file_b')];
    let store = collect(items);

    let result = await registerPendingAttachments({
      items,
      conversationId: 'conv_1',
      register: async fileId => ({ ok: true, value: registeredFor(`att_${fileId}`) }),
      dispatch: store.dispatch
    });

    expect(result?.map(item => item.id)).toEqual(['att_existing', 'att_file_b']);
    expect(store.state.map(item => item.status)).toEqual(['ready', 'ready']);
  });

  it('returns null and marks the failing item when registration fails', async () => {
    let items = [uploaded('a', 'file_a'), uploaded('b', 'file_b')];
    let store = collect(items);
    let calls = 0;

    let result = await registerPendingAttachments({
      items,
      conversationId: 'conv_1',
      register: async () => {
        calls++;
        return { ok: false, message: 'nope' };
      },
      dispatch: store.dispatch
    });

    expect(result).toBeNull();
    expect(calls).toBe(1);
    expect(store.state[0]).toMatchObject({ status: 'error', error: 'nope' });
  });

  it('returns null when an item has not finished uploading', async () => {
    let items = [makeItem('a')];
    let store = collect(items);

    let result = await registerPendingAttachments({
      items,
      conversationId: 'conv_1',
      register: async () => ({ ok: true, value: registeredFor('att_1') }),
      dispatch: store.dispatch
    });

    expect(result).toBeNull();
  });
});
