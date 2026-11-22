import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  Instance,
  ProductAssistantConversation,
  ProductAssistantScopedFile,
  ProductAssistantScopedFileArea,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import type { AttachmentContentPayload } from '../lib/attachments/register';
import {
  productAssistantConversationParticipantService,
  productAssistantProjectAccessService
} from './participant';

export type ProductAssistantScopedFileRecord = Omit<ProductAssistantScopedFile, 'content'>;

export type ProductAssistantScopedFileWithContent = {
  scopedFile: ProductAssistantScopedFileRecord;
  content: AttachmentContentPayload;
};

export type ProductAssistantProjectScopedFileArea = Extract<
  ProductAssistantScopedFileArea,
  'project_workspace' | 'project_memories'
>;

let projectAreas = [
  'project_workspace',
  'project_memories'
] satisfies ProductAssistantProjectScopedFileArea[];

let listOmit = { content: true } as const;

let encodeContent = (bytes: Uint8Array): AttachmentContentPayload => {
  try {
    return {
      encoding: 'utf-8',
      data: new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    };
  } catch {
    return { encoding: 'base64', data: Buffer.from(bytes).toString('base64') };
  }
};

let toEventPayload = (
  d: Pick<ProductAssistantScopedFile, 'id' | 'area' | 'path' | 'byteSize' | 'version'>
) => ({
  id: d.id,
  area: d.area,
  path: d.path,
  byteSize: d.byteSize,
  version: d.version
});

type ProjectScope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  assistantProjectId: string;
};

type ConversationScope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  conversation: ProductAssistantConversation;
};

type ActorScope = {
  actor: ResourceActor;
};

class ProductAssistantScopedFileServiceImpl {
  private async getProject(d: ProjectScope) {
    let assistantProject = await db.productAssistantProject.findFirst({
      where: productAssistantProjectAccessService.projectWhere(d)
    });
    if (!assistantProject) {
      throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
    }

    return assistantProject;
  }

  private assertConversationAccess(d: ConversationScope) {
    productAssistantConversationParticipantService.assertConversationAccess(d);
  }

  private async findProjectFile(d: ProjectScope & { scopedFileId: string }) {
    let assistantProject = await this.getProject(d);

    let scopedFile = await db.productAssistantScopedFile.findFirst({
      where: {
        id: d.scopedFileId,
        assistantProjectOid: assistantProject.oid,
        area: { in: projectAreas }
      }
    });
    if (!scopedFile) {
      throw new ServiceError(notFoundError('assistant_scoped_file', d.scopedFileId));
    }

    return { assistantProject, scopedFile };
  }

  private async findConversationFile(d: ConversationScope & { scopedFileId: string }) {
    this.assertConversationAccess(d);

    let scopedFile = await db.productAssistantScopedFile.findFirst({
      where: {
        id: d.scopedFileId,
        conversationOid: d.conversation.oid,
        area: 'conversation_workspace'
      }
    });
    if (!scopedFile) {
      throw new ServiceError(notFoundError('assistant_scoped_file', d.scopedFileId));
    }

    return scopedFile;
  }

  private async findPersonalMemory(d: ActorScope & { scopedFileId: string }) {
    let scopedFile = await db.productAssistantScopedFile.findFirst({
      where: {
        id: d.scopedFileId,
        resourceActorOid: d.actor.oid,
        area: 'personal_memories'
      }
    });
    if (!scopedFile) {
      throw new ServiceError(notFoundError('assistant_scoped_file', d.scopedFileId));
    }

    return scopedFile;
  }

  private withoutContent(scopedFile: ProductAssistantScopedFile) {
    let { content: _content, ...record } = scopedFile;

    return record;
  }

  async list(d: ProjectScope & { area?: ProductAssistantProjectScopedFileArea }) {
    let assistantProject = await this.getProject(d);

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.productAssistantScopedFile.findMany({
            ...opts,
            where: {
              assistantProjectOid: assistantProject.oid,
              area: d.area ?? { in: projectAreas }
            },
            omit: listOmit
          })
      )
    );
  }

  async get(
    d: ProjectScope & { scopedFileId: string }
  ): Promise<ProductAssistantScopedFileRecord> {
    let { scopedFile } = await this.findProjectFile(d);

    return this.withoutContent(scopedFile);
  }

  async getContent(
    d: ProjectScope & { scopedFileId: string }
  ): Promise<ProductAssistantScopedFileWithContent> {
    let { scopedFile } = await this.findProjectFile(d);

    return {
      scopedFile: this.withoutContent(scopedFile),
      content: encodeContent(scopedFile.content)
    };
  }

  async delete(
    d: ProjectScope & { auditScope: AuditScope; scopedFileId: string }
  ): Promise<ProductAssistantScopedFileRecord> {
    let { assistantProject, scopedFile } = await this.findProjectFile(d);

    let event = {
      assistantProject: { id: assistantProject.id },
      scopedFile: toEventPayload(scopedFile),
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.project.scoped_file.deleted:before', event);

    await withTransaction(async tx => {
      await tx.productAssistantScopedFile.deleteMany({ where: { oid: scopedFile.oid } });

      await Fabric.fire('assistant.project.scoped_file.deleted:after', event);
    });

    return this.withoutContent(scopedFile);
  }

  async listForConversation(d: ConversationScope) {
    this.assertConversationAccess(d);

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.productAssistantScopedFile.findMany({
            ...opts,
            where: { conversationOid: d.conversation.oid, area: 'conversation_workspace' },
            omit: listOmit
          })
      )
    );
  }

  async getContentForConversation(
    d: ConversationScope & { scopedFileId: string }
  ): Promise<ProductAssistantScopedFileWithContent> {
    let scopedFile = await this.findConversationFile(d);

    return {
      scopedFile: this.withoutContent(scopedFile),
      content: encodeContent(scopedFile.content)
    };
  }

  async deleteForConversation(
    d: ConversationScope & { auditScope: AuditScope; scopedFileId: string }
  ): Promise<ProductAssistantScopedFileRecord> {
    let scopedFile = await this.findConversationFile(d);

    let event = {
      conversation: { id: d.conversation.id },
      scopedFile: toEventPayload(scopedFile),
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.conversation.scoped_file.deleted:before', event);

    await withTransaction(async tx => {
      await tx.productAssistantScopedFile.deleteMany({ where: { oid: scopedFile.oid } });

      await Fabric.fire('assistant.conversation.scoped_file.deleted:after', event);
    });

    return this.withoutContent(scopedFile);
  }

  async listForActor(d: ActorScope) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.productAssistantScopedFile.findMany({
            ...opts,
            where: { resourceActorOid: d.actor.oid, area: 'personal_memories' },
            omit: listOmit
          })
      )
    );
  }

  async getContentForActor(
    d: ActorScope & { scopedFileId: string }
  ): Promise<ProductAssistantScopedFileWithContent> {
    let scopedFile = await this.findPersonalMemory(d);

    return {
      scopedFile: this.withoutContent(scopedFile),
      content: encodeContent(scopedFile.content)
    };
  }

  async deleteForActor(
    d: ActorScope & { auditScope: AuditScope; scopedFileId: string }
  ): Promise<ProductAssistantScopedFileRecord> {
    let scopedFile = await this.findPersonalMemory(d);

    let event = {
      scopedFile: toEventPayload(scopedFile),
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.memory.scoped_file.deleted:before', event);

    await withTransaction(async tx => {
      await tx.productAssistantScopedFile.deleteMany({ where: { oid: scopedFile.oid } });

      await Fabric.fire('assistant.memory.scoped_file.deleted:after', event);
    });

    return this.withoutContent(scopedFile);
  }
}

export let productAssistantScopedFileService = Service.create(
  'productAssistantScopedFileService',
  () => new ProductAssistantScopedFileServiceImpl()
).build();
