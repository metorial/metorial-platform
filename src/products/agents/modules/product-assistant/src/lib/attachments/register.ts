import {
  badRequestError,
  conflictError,
  forbiddenError,
  ServiceError
} from '@lowerdeck/error';
import type { AuditScope } from '@metorial/audit-scope';
import type { File, Instance, Project, ResourceActor } from '@metorial/db';
import { db, withTransaction } from '@metorial/db';
import {
  assistantAttachmentFilePurposeSlug,
  fileLinkService,
  fileReferenceService,
  fileService
} from '@metorial/module-file';
import { createHash } from 'node:crypto';
import type { AssistantAccess } from '../definitions/implementation';
import { loadAttachmentBytes } from './content';
import { dedupeAttachmentName, normalizeAttachmentName } from './path';
import {
  assertAttachmentFileSizeBounded,
  decodeAttachmentText,
  validateAttachmentContent,
  type ValidatedAttachmentContent
} from './validate';

export type AttachmentContentPayload = { encoding: 'utf-8' | 'base64'; data: string };

export type AttachmentRegistrationLimits = {
  maxCount: number;
  maxTextBytes: number;
  scopeLabel: string;
  itemLabel: string;
  textLabel: string;
};

type RegistrableFile = Awaited<ReturnType<typeof fileService.getFileById>>;

export let loadRegistrableAttachmentFile = async (d: {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  access: AssistantAccess;
  fileId: string;
  alreadyRegisteredMessage: string;
}) => {
  let file = await fileService.getFileById({
    project: d.project,
    instance: d.instance,
    fileId: d.fileId,
    authorization: d.access.authorization,
    defaultPermissions: d.access.defaultPermissions,
    overridePermissions: d.access.overridePermissions
  });

  if (file.status != 'active') {
    throw new ServiceError(badRequestError({ message: 'The file has been deleted.' }));
  }
  if (file.purpose.slug != assistantAttachmentFilePurposeSlug) {
    throw new ServiceError(
      badRequestError({
        message: `Files must be uploaded with the ${assistantAttachmentFilePurposeSlug} purpose to be attached.`
      })
    );
  }
  if (file.createdByResourceActorOid !== d.actor.oid) {
    throw new ServiceError(
      forbiddenError({ message: 'Only the actor who uploaded a file can attach it.' })
    );
  }

  let [conversationAttachment, projectFile] = await Promise.all([
    db.productAssistantConversationAttachment.findUnique({
      where: { fileOid: file.oid },
      select: { oid: true }
    }),
    db.productAssistantProjectFile.findUnique({
      where: { fileOid: file.oid },
      select: { oid: true }
    })
  ]);
  if (conversationAttachment || projectFile) {
    throw new ServiceError(conflictError({ message: d.alreadyRegisteredMessage }));
  }

  assertAttachmentFileSizeBounded(Number(file.fileSize));
  let bytes = await loadAttachmentBytes({ file });
  let validated = validateAttachmentContent({ fileName: file.fileName, bytes });
  let sha256 = createHash('sha256').update(bytes).digest('hex');

  return { file, validated, sha256 };
};

export let planAttachmentRegistration = (d: {
  existing: { name: string; kind: 'text' | 'image'; byteSize: number }[];
  fileName: string;
  validated: ValidatedAttachmentContent;
  limits: AttachmentRegistrationLimits;
}) => {
  if (d.existing.length >= d.limits.maxCount) {
    throw new ServiceError(
      badRequestError({
        message: `A ${d.limits.scopeLabel} can have at most ${d.limits.maxCount} ${d.limits.itemLabel}.`
      })
    );
  }

  if (d.validated.kind == 'text') {
    let textBytes = d.existing
      .filter(item => item.kind == 'text')
      .reduce((total, item) => total + item.byteSize, 0);

    if (textBytes + d.validated.byteSize > d.limits.maxTextBytes) {
      throw new ServiceError(
        badRequestError({
          message: `A ${d.limits.scopeLabel} can have at most ${d.limits.maxTextBytes / (1024 * 1024)} MiB of ${d.limits.textLabel}.`
        })
      );
    }
  }

  return {
    name: dedupeAttachmentName(
      normalizeAttachmentName(d.fileName),
      d.existing.map(item => item.name)
    )
  };
};

export let registerFileReference = async (d: {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  file: RegistrableFile;
  entityType: string;
  entityId: string;
}) => {
  let link = await fileLinkService.createFileLink({
    project: d.project,
    instance: d.instance,
    file: d.file,
    input: { actor: d.actor }
  });

  await fileReferenceService.upsertFileReference({
    project: d.project,
    instance: d.instance,
    fileLink: link,
    input: { entityType: d.entityType, entityId: d.entityId }
  });
};

export let releaseFileReference = async (d: { entityType: string; entityId: string }) =>
  await withTransaction(async tx => {
    let reference = await tx.fileReference.findFirst({
      where: { entityType: d.entityType, entityId: d.entityId }
    });

    if (reference) {
      await fileReferenceService.deleteReferenceAndLinkIfUnused({ fileReference: reference });
    }
  });

export let deleteRegisteredFileQuietly = async (d: { file: File; auditScope: AuditScope }) => {
  // The registration is already gone; a file that fails to delete only costs storage.
  await fileService.deleteFile({ file: d.file, auditScope: d.auditScope }).catch(() => {});
};

export let encodeAttachmentContent = (d: {
  kind: 'text' | 'image';
  bytes: Buffer;
}): AttachmentContentPayload =>
  d.kind == 'text'
    ? { encoding: 'utf-8', data: decodeAttachmentText(d.bytes) }
    : { encoding: 'base64', data: d.bytes.toString('base64') };
