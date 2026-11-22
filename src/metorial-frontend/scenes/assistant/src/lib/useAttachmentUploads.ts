import {
  useCreateAssistantAttachment,
  useCurrentInstance,
  useCurrentOrganization,
  useDeleteAssistantAttachment,
  useUploadAssistantAttachmentFile
} from '@metorial/state';
import { useCallback, useReducer, useRef, useState } from 'react';
import { validateAttachmentBatch } from './attachmentRules';
import {
  composerAttachmentsReducer,
  createComposerAttachment,
  hasAttachmentErrors,
  hasBusyAttachments,
  registerPendingAttachments,
  runAttachmentUpload,
  type RegisteredAttachment,
  type StepResult
} from './attachmentUploads';

let localIdCounter = 0;

let nextLocalId = () => `attachment-${Date.now()}-${localIdCounter++}`;

export let useAttachmentUploads = (p: { conversationId?: string | null }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let upload = useUploadAssistantAttachmentFile();
  let create = useCreateAssistantAttachment();
  let remove = useDeleteAssistantAttachment();
  let [items, dispatch] = useReducer(composerAttachmentsReducer, []);
  let [errors, setErrors] = useState<string[]>([]);
  let itemsRef = useRef(items);
  itemsRef.current = items;

  let organizationId = organization.data?.id;
  let instanceId = instance.data?.id;

  let register = useCallback(
    async (
      fileId: string,
      conversationId: string
    ): Promise<StepResult<RegisteredAttachment>> => {
      if (!organizationId || !instanceId) {
        return { ok: false, message: 'Missing organization or instance.' };
      }

      let [attachment, error] = await create.mutate({
        organizationId,
        instanceId,
        assistantConversationId: conversationId,
        fileId
      });

      if (error || !attachment) {
        return { ok: false, message: error?.data.message ?? 'Unable to attach this file.' };
      }

      return {
        ok: true,
        value: {
          id: attachment.id,
          name: attachment.name,
          mediaType: attachment.mediaType,
          kind: attachment.kind,
          size: attachment.size
        }
      };
    },
    [create.mutate, instanceId, organizationId]
  );

  let addFiles = useCallback(
    (files: File[]) => {
      if (!instanceId || !files.length) return;

      let { accepted, errors: rejected } = validateAttachmentBatch(
        files,
        itemsRef.current.length
      );
      setErrors(rejected);

      let created = accepted.map(({ file, kind }) => ({
        file,
        item: createComposerAttachment({
          localId: nextLocalId(),
          name: file.name,
          size: file.size,
          kind
        })
      }));
      if (!created.length) return;

      dispatch({ type: 'add', items: created.map(entry => entry.item) });

      for (let { file, item } of created) {
        void runAttachmentUpload({
          localId: item.localId,
          conversationId: p.conversationId ?? null,
          dispatch,
          register,
          upload: async onProgress => {
            let [uploaded, error] = await upload.mutate({
              instanceId,
              file,
              onProgress: progress => onProgress(progress.ratio)
            });

            if (error || !uploaded) {
              return { ok: false, message: error?.data.message ?? 'Upload failed.' };
            }

            return { ok: true, value: { fileId: uploaded.id } };
          }
        });
      }
    },
    [instanceId, p.conversationId, register, upload.mutate]
  );

  let removeItem = useCallback(
    (localId: string) => {
      let item = itemsRef.current.find(entry => entry.localId == localId);
      dispatch({ type: 'remove', localId });

      if (!item?.registered || !p.conversationId || !organizationId || !instanceId) return;

      void remove.mutate({
        organizationId,
        instanceId,
        assistantConversationId: p.conversationId,
        assistantConversationAttachmentId: item.registered.id
      });
    },
    [instanceId, organizationId, p.conversationId, remove.mutate]
  );

  let clear = useCallback(() => {
    dispatch({ type: 'clear' });
    setErrors([]);
  }, []);

  let registerPending = useCallback(
    (conversationId: string) =>
      registerPendingAttachments({
        items: itemsRef.current,
        conversationId,
        register,
        dispatch
      }),
    [register]
  );

  return {
    items,
    errors,
    addFiles,
    remove: removeItem,
    clear,
    dismissErrors: () => setErrors([]),
    registerPending,
    RenderRemoveError: remove.RenderError,
    isBusy: hasBusyAttachments(items),
    hasErrors: hasAttachmentErrors(items),
    registered: items.flatMap(item => (item.registered ? [item.registered] : []))
  };
};

export type AttachmentUploads = ReturnType<typeof useAttachmentUploads>;
