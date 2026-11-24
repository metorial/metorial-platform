import {
  db,
  ID,
  type ProductAssistantConversation,
  type ProductAssistantSlackMessage
} from '@metorial/db';
import { fileService, purposes } from '@metorial/module-file';
import {
  attachmentImageMaxBytes,
  attachmentNameMaxLength,
  attachmentsPerMessageMax,
  attachmentTextMaxBytes,
  productAssistantConversationAttachmentService,
  validateAttachmentContent
} from '@metorial/module-product-assistant';
import { getServiceErrorMessage, type SlackFile } from '@metorial/module-slack';
import type { SlackLinkAccess } from './access';

let DOWNLOAD_TIMEOUT_MS = 20_000;
let allowedFileHosts = ['files.slack.com'];
let imageMimeTypes = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

export type SlackAttachmentResult = {
  attachmentIds: string[];
  rejected: { name: string; reason: string }[];
};

let isAllowedFileUrl = (raw: string) => {
  try {
    let url = new URL(raw);
    return url.protocol == 'https:' && allowedFileHosts.includes(url.hostname);
  } catch {
    return false;
  }
};

let preCheck = (file: SlackFile) => {
  let name = file.name ?? file.title ?? '';
  if (!name) return 'The file has no name.';
  if (name.length > attachmentNameMaxLength) {
    return `File names can be at most ${attachmentNameMaxLength} characters.`;
  }
  if (file.mode == 'external' || file.mode == 'tombstone' || file.mode == 'hidden_by_limit') {
    return 'Files stored outside Slack cannot be attached.';
  }

  let url = file.url_private_download ?? file.url_private;
  if (!url || !isAllowedFileUrl(url)) return 'The file could not be downloaded from Slack.';

  let limit = imageMimeTypes.has(file.mimetype ?? '')
    ? attachmentImageMaxBytes
    : attachmentTextMaxBytes;
  if (typeof file.size == 'number' && file.size > Math.max(limit, attachmentTextMaxBytes)) {
    return `The file is ${file.size} bytes, which is more than the ${
      limit == attachmentImageMaxBytes
        ? `${attachmentImageMaxBytes / 1_000_000} MB`
        : `${attachmentTextMaxBytes / 1024} KiB`
    } limit.`;
  }

  return null;
};

let download = async (d: { url: string; botToken: string; maxBytes: number }) => {
  let response = await fetch(d.url, {
    headers: { Authorization: `Bearer ${d.botToken}` },
    redirect: 'manual',
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)
  });
  if (!response.ok || !response.body) throw new Error(`Slack returned ${response.status}`);

  let contentType = response.headers.get('content-type') ?? '';
  if (contentType.startsWith('text/html')) throw new Error('Slack returned a login page');

  let chunks: Uint8Array[] = [];
  let size = 0;
  let reader = response.body.getReader();

  while (true) {
    let { done, value } = await reader.read();
    if (done || !value) break;

    size += value.byteLength;
    if (size > d.maxBytes) {
      await reader.cancel();
      throw new Error('too_large');
    }
    chunks.push(value);
  }

  let bytes = new Uint8Array(size);
  let offset = 0;
  for (let chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
};

let recordFile = async (d: {
  slackMessage: ProductAssistantSlackMessage;
  file: SlackFile;
  name: string;
  status: 'accepted' | 'rejected';
  rejectionReason?: string;
  fileOid?: bigint;
  attachmentId?: string;
}) =>
  await db.productAssistantSlackFile.upsert({
    where: {
      slackMessageOid_slackFileId: {
        slackMessageOid: d.slackMessage.oid,
        slackFileId: d.file.id
      }
    },
    create: {
      id: await ID.generateId('productAssistantSlackFile'),
      status: d.status,
      slackTeamId: d.slackMessage.slackTeamId,
      slackFileId: d.file.id,
      name: d.name,
      rejectionReason: d.rejectionReason,
      attachmentId: d.attachmentId,
      slackMessageOid: d.slackMessage.oid,
      fileOid: d.fileOid
    },
    update: {
      status: d.status,
      rejectionReason: d.rejectionReason ?? null,
      attachmentId: d.attachmentId ?? null,
      fileOid: d.fileOid ?? null
    }
  });

export let ingestSlackFiles = async (d: {
  files: SlackFile[];
  botToken: string;
  slackMessage: ProductAssistantSlackMessage;
  conversation: ProductAssistantConversation;
  access: SlackLinkAccess;
}): Promise<SlackAttachmentResult> => {
  let result: SlackAttachmentResult = { attachmentIds: [], rejected: [] };
  if (!d.files.length) return result;

  let existing = await db.productAssistantSlackFile.findMany({
    where: { slackMessageOid: d.slackMessage.oid }
  });
  let existingByFileId = new Map(existing.map(file => [file.slackFileId, file]));

  let purpose = await purposes.assistant_attachment;

  for (let [index, file] of d.files.entries()) {
    let name = file.name ?? file.title ?? file.id;

    let previous = existingByFileId.get(file.id);
    if (previous?.status == 'accepted' && previous.attachmentId) {
      result.attachmentIds.push(previous.attachmentId);
      continue;
    }
    if (previous?.status == 'rejected') {
      result.rejected.push({ name, reason: previous.rejectionReason ?? 'It was rejected.' });
      continue;
    }

    let reject = async (reason: string) => {
      result.rejected.push({ name, reason });
      await recordFile({
        slackMessage: d.slackMessage,
        file,
        name,
        status: 'rejected',
        rejectionReason: reason
      });
    };

    if (index >= attachmentsPerMessageMax) {
      await reject(`Only ${attachmentsPerMessageMax} files can be attached to one message.`);
      continue;
    }

    let preCheckError = preCheck(file);
    if (preCheckError) {
      await reject(preCheckError);
      continue;
    }

    let bytes: Uint8Array;
    try {
      bytes = await download({
        url: (file.url_private_download ?? file.url_private)!,
        botToken: d.botToken,
        maxBytes: Math.max(attachmentImageMaxBytes, attachmentTextMaxBytes)
      });
    } catch (error) {
      await reject(
        error instanceof Error && error.message == 'too_large'
          ? 'The file is larger than the attachment limit.'
          : 'The file could not be downloaded from Slack.'
      );
      continue;
    }

    let validated: ReturnType<typeof validateAttachmentContent>;
    try {
      validated = validateAttachmentContent({ fileName: name, bytes });
    } catch (error) {
      await reject(getServiceErrorMessage(error) ?? 'The file cannot be attached.');
      continue;
    }

    try {
      let stored = await fileService.createUploadedFile({
        project: d.access.project,
        instance: d.access.instance,
        auditScope: d.access.auditScope,
        purpose: purpose.id,
        file: new Blob([bytes as BlobPart], { type: validated.mediaType }),
        input: {
          name,
          mimeType: validated.mediaType,
          authorization: d.access.access.authorization
        }
      });

      let attachment = await productAssistantConversationAttachmentService.create({
        project: d.access.project,
        instance: d.access.instance,
        actor: d.access.actor,
        conversation: d.conversation,
        access: d.access.access,
        auditScope: d.access.auditScope,
        fileId: stored.id
      });

      await recordFile({
        slackMessage: d.slackMessage,
        file,
        name,
        status: 'accepted',
        fileOid: stored.oid,
        attachmentId: attachment.id
      });
      result.attachmentIds.push(attachment.id);
    } catch (error) {
      let message = getServiceErrorMessage(error);
      if (!message) throw error;
      await reject(message);
    }
  }

  return result;
};
