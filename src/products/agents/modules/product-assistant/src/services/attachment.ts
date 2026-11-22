import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  Instance,
  Prisma,
  ProductAssistantConversation,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { loadAttachmentBytes } from '../lib/attachments/content';
import {
  attachmentsPerConversationMax,
  attachmentsPerMessageMax,
  attachmentTextTotalMaxBytes
} from '../lib/attachments/limits';
import {
  deleteRegisteredFileQuietly,
  encodeAttachmentContent,
  loadRegistrableAttachmentFile,
  planAttachmentRegistration,
  registerFileReference,
  releaseFileReference,
  type AttachmentContentPayload
} from '../lib/attachments/register';
import type { ValidatedAttachmentContent } from '../lib/attachments/validate';
import type { AssistantAccess } from '../lib/definitions/implementation';
import type { State } from '../types';
import { productAssistantConversationParticipantService } from './participant';

export let attachmentReferenceEntityType = 'assistant_conversation_attachment';

let attachmentInclude = {
  file: true
} satisfies Prisma.ProductAssistantConversationAttachmentInclude;

export type ProductAssistantConversationAttachmentRecord =
  Prisma.ProductAssistantConversationAttachmentGetPayload<{
    include: typeof attachmentInclude;
  }>;

export type ProductAssistantConversationAttachmentWithContent = {
  attachment: ProductAssistantConversationAttachmentRecord;
  content: AttachmentContentPayload;
};

type Scope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  conversation: ProductAssistantConversation;
};

let toEventPayload = (d: {
  conversation: Pick<ProductAssistantConversation, 'id'>;
  attachment: ProductAssistantConversationAttachmentRecord;
}) => ({
  conversation: { id: d.conversation.id },
  attachment: {
    id: d.attachment.id,
    name: d.attachment.name,
    kind: d.attachment.kind,
    mediaType: d.attachment.mediaType,
    byteSize: d.attachment.byteSize,
    fileId: d.attachment.file.id
  }
});

class ProductAssistantConversationAttachmentServiceImpl {
  private assertAccess(d: Scope) {
    productAssistantConversationParticipantService.assertConversationAccess(d);
  }

  private async planNewAttachment(d: {
    conversation: ProductAssistantConversation;
    fileName: string;
    validated: ValidatedAttachmentContent;
  }) {
    return await withTransaction(
      async tx =>
        planAttachmentRegistration({
          existing: await tx.productAssistantConversationAttachment.findMany({
            where: { conversationOid: d.conversation.oid },
            select: { name: true, kind: true, byteSize: true }
          }),
          fileName: d.fileName,
          validated: d.validated,
          limits: {
            maxCount: attachmentsPerConversationMax,
            maxTextBytes: attachmentTextTotalMaxBytes,
            scopeLabel: 'conversation',
            itemLabel: 'attachments',
            textLabel: 'attached text'
          }
        }),
      { ifExists: true }
    );
  }

  async create(
    d: Scope & {
      access: AssistantAccess;
      auditScope: AuditScope;
      fileId: string;
    }
  ) {
    this.assertAccess(d);

    let { file, validated, sha256 } = await loadRegistrableAttachmentFile({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      access: d.access,
      fileId: d.fileId,
      alreadyRegisteredMessage: 'This file is already attached to a conversation.'
    });

    let id = await ID.generateId('productAssistantConversationAttachment');
    let plan = await this.planNewAttachment({
      conversation: d.conversation,
      fileName: file.fileName,
      validated
    });

    let event = {
      conversation: { id: d.conversation.id },
      attachment: {
        id,
        name: plan.name,
        kind: validated.kind,
        mediaType: validated.mediaType,
        byteSize: validated.byteSize,
        fileId: file.id
      },
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.conversation.attachment.created:before', event);

    return await withTransaction(async tx => {
      let finalPlan = await this.planNewAttachment({
        conversation: d.conversation,
        fileName: file.fileName,
        validated
      });

      await registerFileReference({
        project: d.project,
        instance: d.instance,
        actor: d.actor,
        file,
        entityType: attachmentReferenceEntityType,
        entityId: id
      });

      let attachment = await tx.productAssistantConversationAttachment.create({
        data: {
          id,
          kind: validated.kind,
          name: finalPlan.name,
          mediaType: validated.mediaType,
          byteSize: validated.byteSize,
          sha256,
          conversationOid: d.conversation.oid,
          fileOid: file.oid,
          createdByResourceActorOid: d.actor.oid
        },
        include: attachmentInclude
      });

      await Fabric.fire('assistant.conversation.attachment.created:after', {
        ...event,
        attachment: toEventPayload({ conversation: d.conversation, attachment }).attachment
      });

      return attachment;
    });
  }

  async list(d: Scope) {
    this.assertAccess(d);

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.productAssistantConversationAttachment.findMany({
            ...opts,
            where: { conversationOid: d.conversation.oid },
            include: attachmentInclude
          })
      )
    );
  }

  async get(d: Scope & { attachmentId: string }) {
    this.assertAccess(d);

    let attachment = await db.productAssistantConversationAttachment.findFirst({
      where: { id: d.attachmentId, conversationOid: d.conversation.oid },
      include: attachmentInclude
    });
    if (!attachment) {
      throw new ServiceError(
        notFoundError('assistant_conversation_attachment', d.attachmentId)
      );
    }

    return attachment;
  }

  async getWithContent(
    d: Scope & { attachmentId: string }
  ): Promise<ProductAssistantConversationAttachmentWithContent> {
    let attachment = await this.get(d);
    let bytes = await this.loadContent({ attachment });

    return {
      attachment,
      content: encodeAttachmentContent({ kind: attachment.kind, bytes })
    };
  }

  async loadContent(d: {
    attachment: Pick<ProductAssistantConversationAttachmentRecord, 'file'>;
  }) {
    return await loadAttachmentBytes({ file: d.attachment.file });
  }

  async delete(d: Scope & { auditScope: AuditScope; attachmentId: string }) {
    let attachment = await this.get(d);

    let event = {
      ...toEventPayload({ conversation: d.conversation, attachment }),
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.conversation.attachment.deleted:before', event);

    await withTransaction(async tx => {
      await tx.productAssistantConversationAttachment.deleteMany({
        where: { oid: attachment.oid }
      });

      await releaseFileReference({
        entityType: attachmentReferenceEntityType,
        entityId: attachment.id
      });

      await Fabric.fire('assistant.conversation.attachment.deleted:after', event);
    });

    await deleteRegisteredFileQuietly({ file: attachment.file, auditScope: d.auditScope });

    return attachment;
  }

  async resolveForMessage(d: Scope & { attachmentIds: string[] }) {
    this.assertAccess(d);

    if (new Set(d.attachmentIds).size != d.attachmentIds.length) {
      throw new ServiceError(
        badRequestError({ message: 'Each attachment can only be added to a message once.' })
      );
    }
    if (d.attachmentIds.length > attachmentsPerMessageMax) {
      throw new ServiceError(
        badRequestError({
          message: `A message can have at most ${attachmentsPerMessageMax} attachments.`
        })
      );
    }

    let rows = await db.productAssistantConversationAttachment.findMany({
      where: {
        id: { in: d.attachmentIds },
        conversationOid: d.conversation.oid,
        createdByResourceActorOid: d.actor.oid
      },
      include: attachmentInclude
    });
    let rowsById = new Map(rows.map(row => [row.id, row]));

    return d.attachmentIds.map(attachmentId => {
      let row = rowsById.get(attachmentId);
      if (!row)
        throw new ServiceError(
          notFoundError('assistant_conversation_attachment', attachmentId)
        );

      return row;
    });
  }

  async listForHistory(d: {
    conversation: Pick<ProductAssistantConversation, 'oid'>;
    messageIds?: string[];
  }) {
    if (!d.messageIds) {
      return await db.productAssistantConversationAttachment.findMany({
        where: { conversationOid: d.conversation.oid },
        include: attachmentInclude,
        orderBy: { oid: 'asc' }
      });
    }

    let messages = await db.productAssistantMessage.findMany({
      where: {
        id: { in: d.messageIds },
        conversations: { some: { conversationOid: d.conversation.oid } }
      },
      select: { state: true }
    });

    let attachmentIds = new Set<string>();
    for (let message of messages) {
      for (let item of (message.state as unknown as State).items ?? []) {
        if (item.type != 'message') continue;

        for (let part of item.message.parts) {
          if (part.type == 'attachment') attachmentIds.add(part.attachmentId);
        }
      }
    }

    return await db.productAssistantConversationAttachment.findMany({
      where: { id: { in: [...attachmentIds] }, conversationOid: d.conversation.oid },
      include: attachmentInclude,
      orderBy: { oid: 'asc' }
    });
  }
}

export let productAssistantConversationAttachmentService = Service.create(
  'productAssistantConversationAttachmentService',
  () => new ProductAssistantConversationAttachmentServiceImpl()
).build();
