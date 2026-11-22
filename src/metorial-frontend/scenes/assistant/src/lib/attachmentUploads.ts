import type { AttachmentKind } from './attachmentRules';

export type ComposerAttachmentStatus =
  'uploading' | 'uploaded' | 'registering' | 'ready' | 'error';

export type RegisteredAttachment = {
  id: string;
  name: string;
  mediaType: string;
  kind: AttachmentKind;
  size: number;
};

export type ComposerAttachment = {
  localId: string;
  name: string;
  size: number;
  kind: AttachmentKind;
  status: ComposerAttachmentStatus;
  progress: number;
  fileId?: string;
  registered?: RegisteredAttachment;
  error?: string;
};

export type ComposerAttachmentAction =
  | { type: 'add'; items: ComposerAttachment[] }
  | { type: 'progress'; localId: string; progress: number }
  | { type: 'uploaded'; localId: string; fileId: string }
  | { type: 'registering'; localId: string }
  | { type: 'ready'; localId: string; registered: RegisteredAttachment }
  | { type: 'failed'; localId: string; error: string }
  | { type: 'remove'; localId: string }
  | { type: 'clear' };

export type StepResult<T> = { ok: true; value: T } | { ok: false; message: string };

export let composerAttachmentsReducer = (
  state: ComposerAttachment[],
  action: ComposerAttachmentAction
): ComposerAttachment[] => {
  let update = (localId: string, patch: Partial<ComposerAttachment>) =>
    state.map(item => (item.localId == localId ? { ...item, ...patch } : item));

  switch (action.type) {
    case 'add':
      return [...state, ...action.items];
    case 'progress':
      return update(action.localId, { progress: Math.min(1, Math.max(0, action.progress)) });
    case 'uploaded':
      return update(action.localId, {
        status: 'uploaded',
        progress: 1,
        fileId: action.fileId,
        error: undefined
      });
    case 'registering':
      return update(action.localId, { status: 'registering', error: undefined });
    case 'ready':
      return update(action.localId, {
        status: 'ready',
        progress: 1,
        registered: action.registered,
        error: undefined
      });
    case 'failed':
      return update(action.localId, { status: 'error', error: action.error });
    case 'remove':
      return state.filter(item => item.localId != action.localId);
    case 'clear':
      return [];
  }
};

export let createComposerAttachment = (d: {
  localId: string;
  name: string;
  size: number;
  kind: AttachmentKind;
}): ComposerAttachment => ({
  localId: d.localId,
  name: d.name,
  size: d.size,
  kind: d.kind,
  status: 'uploading',
  progress: 0
});

export let isAttachmentSettled = (item: ComposerAttachment) =>
  item.status == 'ready' || item.status == 'uploaded';

export let isAttachmentBusy = (item: ComposerAttachment) =>
  item.status == 'uploading' || item.status == 'registering';

export let hasAttachmentErrors = (items: ComposerAttachment[]) =>
  items.some(item => item.status == 'error');

export let hasBusyAttachments = (items: ComposerAttachment[]) => items.some(isAttachmentBusy);

export let runAttachmentUpload = async (d: {
  localId: string;
  conversationId: string | null;
  upload: (onProgress: (ratio: number) => void) => Promise<StepResult<{ fileId: string }>>;
  register: (
    fileId: string,
    conversationId: string
  ) => Promise<StepResult<RegisteredAttachment>>;
  dispatch: (action: ComposerAttachmentAction) => void;
}) => {
  let uploaded = await d.upload(ratio =>
    d.dispatch({ type: 'progress', localId: d.localId, progress: ratio })
  );

  if (!uploaded.ok) {
    d.dispatch({ type: 'failed', localId: d.localId, error: uploaded.message });
    return;
  }

  d.dispatch({ type: 'uploaded', localId: d.localId, fileId: uploaded.value.fileId });

  if (!d.conversationId) return;

  await registerUploadedAttachment({
    localId: d.localId,
    fileId: uploaded.value.fileId,
    conversationId: d.conversationId,
    register: d.register,
    dispatch: d.dispatch
  });
};

export let registerUploadedAttachment = async (d: {
  localId: string;
  fileId: string;
  conversationId: string;
  register: (
    fileId: string,
    conversationId: string
  ) => Promise<StepResult<RegisteredAttachment>>;
  dispatch: (action: ComposerAttachmentAction) => void;
}) => {
  d.dispatch({ type: 'registering', localId: d.localId });

  let registered = await d.register(d.fileId, d.conversationId);

  if (!registered.ok) {
    d.dispatch({ type: 'failed', localId: d.localId, error: registered.message });
    return null;
  }

  d.dispatch({ type: 'ready', localId: d.localId, registered: registered.value });
  return registered.value;
};

export let registerPendingAttachments = async (d: {
  items: ComposerAttachment[];
  conversationId: string;
  register: (
    fileId: string,
    conversationId: string
  ) => Promise<StepResult<RegisteredAttachment>>;
  dispatch: (action: ComposerAttachmentAction) => void;
}) => {
  let registered: RegisteredAttachment[] = [];

  for (let item of d.items) {
    if (item.status == 'ready' && item.registered) {
      registered.push(item.registered);
      continue;
    }

    if (item.status != 'uploaded' || !item.fileId) return null;

    let result = await registerUploadedAttachment({
      localId: item.localId,
      fileId: item.fileId,
      conversationId: d.conversationId,
      register: d.register,
      dispatch: d.dispatch
    });
    if (!result) return null;

    registered.push(result);
  }

  return registered;
};
