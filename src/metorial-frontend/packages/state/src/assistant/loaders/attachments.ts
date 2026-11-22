import type {
  DashboardInstanceConversationsAttachmentsCreateBody,
  DashboardInstanceConversationsAttachmentsGetOutput,
  DashboardInstanceConversationsAttachmentsListOutput,
  MetorialFileUploadProgress
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { filesLoader } from '../../files/loaders/files';
import { withAuth } from '../../user';

export type AssistantConversationAttachment =
  DashboardInstanceConversationsAttachmentsListOutput['items'][number];
export type AssistantConversationAttachmentWithContent =
  DashboardInstanceConversationsAttachmentsGetOutput;
export type AssistantAttachmentKind = AssistantConversationAttachment['kind'];

type ConversationScope = {
  organizationId: string;
  instanceId: string;
  assistantConversationId: string;
};

let attachmentListLimit = 100;

export let useUploadAssistantAttachmentFile = filesLoader.createExternalMutator(
  (i: {
    instanceId: string;
    file: File | Blob;
    onProgress?: (progress: MetorialFileUploadProgress) => void;
  }) =>
    withAuth(sdk =>
      sdk.files.upload({
        instanceId: i.instanceId,
        file: i.file,
        purpose: 'assistant_attachment',
        onProgress: i.onProgress
      })
    ),
  {
    disableToast: true
  }
);

export let assistantAttachmentsLoader = createLoader({
  name: 'assistantConversationAttachments',
  parents: [],
  fetch: (i: ConversationScope) =>
    withAuth(sdk =>
      sdk.assistant.conversations.attachments.list(i.instanceId, i.assistantConversationId, {
        limit: attachmentListLimit,
        order: 'asc'
      })
    ),
  mutators: {}
});

export let useAssistantAttachments = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined
) => {
  return assistantAttachmentsLoader.use(
    organizationId && instanceId && assistantConversationId
      ? { organizationId, instanceId, assistantConversationId }
      : null
  );
};

export let useCreateAssistantAttachment = assistantAttachmentsLoader.createExternalMutator(
  (i: ConversationScope & DashboardInstanceConversationsAttachmentsCreateBody) =>
    withAuth(sdk =>
      sdk.assistant.conversations.attachments.create(i.instanceId, i.assistantConversationId, {
        fileId: i.fileId
      })
    ),
  {
    disableToast: true
  }
);

export let useDeleteAssistantAttachment = assistantAttachmentsLoader.createExternalMutator(
  (i: ConversationScope & { assistantConversationAttachmentId: string }) =>
    withAuth(sdk =>
      sdk.assistant.conversations.attachments.delete(
        i.instanceId,
        i.assistantConversationId,
        i.assistantConversationAttachmentId
      )
    ),
  {
    disableToast: true
  }
);

export let assistantAttachmentLoader = createLoader({
  name: 'assistantConversationAttachment',
  parents: [assistantAttachmentsLoader],
  fetch: (i: ConversationScope & { assistantConversationAttachmentId: string }) =>
    withAuth(sdk =>
      sdk.assistant.conversations.attachments.get(
        i.instanceId,
        i.assistantConversationId,
        i.assistantConversationAttachmentId
      )
    ),
  mutators: {}
});

export let useAssistantAttachment = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined,
  assistantConversationId: string | null | undefined,
  assistantConversationAttachmentId: string | null | undefined
) => {
  return assistantAttachmentLoader.use(
    organizationId &&
      instanceId &&
      assistantConversationId &&
      assistantConversationAttachmentId
      ? {
          organizationId,
          instanceId,
          assistantConversationId,
          assistantConversationAttachmentId
        }
      : null
  );
};
