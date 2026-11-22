import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { Instance, Prisma, Project, ResourceActor } from '@metorial/db';
import { db, ID, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { loadAttachmentBytes } from '../lib/attachments/content';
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
import { projectFilesMax, projectFileTextTotalMaxBytes } from '../lib/projectLimits';
import { productAssistantProjectAccessService } from './participant';

export let projectFileReferenceEntityType = 'assistant_project_file';

let projectFileInclude = {
  file: true
} satisfies Prisma.ProductAssistantProjectFileInclude;

export type ProductAssistantProjectFileRecord = Prisma.ProductAssistantProjectFileGetPayload<{
  include: typeof projectFileInclude;
}>;

export type ProductAssistantProjectFileWithContent = {
  projectFile: ProductAssistantProjectFileRecord;
  content: AttachmentContentPayload;
};

type Scope = {
  project: Project;
  instance: Instance;
  actor: ResourceActor;
  assistantProjectId: string;
};

let toEventPayload = (d: {
  assistantProjectId: string;
  projectFile: ProductAssistantProjectFileRecord;
}) => ({
  assistantProject: { id: d.assistantProjectId },
  file: {
    id: d.projectFile.id,
    name: d.projectFile.name,
    kind: d.projectFile.kind,
    mediaType: d.projectFile.mediaType,
    byteSize: d.projectFile.byteSize,
    fileId: d.projectFile.file.id
  }
});

class ProductAssistantProjectFileServiceImpl {
  private async getProject(d: Scope) {
    let assistantProject = await db.productAssistantProject.findFirst({
      where: productAssistantProjectAccessService.projectWhere(d)
    });
    if (!assistantProject) {
      throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
    }

    return assistantProject;
  }

  private async planNewFile(d: {
    assistantProjectOid: bigint;
    fileName: string;
    validated: ValidatedAttachmentContent;
  }) {
    return await withTransaction(
      async tx =>
        planAttachmentRegistration({
          existing: await tx.productAssistantProjectFile.findMany({
            where: { assistantProjectOid: d.assistantProjectOid },
            select: { name: true, kind: true, byteSize: true }
          }),
          fileName: d.fileName,
          validated: d.validated,
          limits: {
            maxCount: projectFilesMax,
            maxTextBytes: projectFileTextTotalMaxBytes,
            scopeLabel: 'project',
            itemLabel: 'files',
            textLabel: 'text files'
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
    let assistantProject = await this.getProject(d);

    let { file, validated, sha256 } = await loadRegistrableAttachmentFile({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      access: d.access,
      fileId: d.fileId,
      alreadyRegisteredMessage: 'This file is already in use as an attachment.'
    });

    let id = await ID.generateId('productAssistantProjectFile');
    let plan = await this.planNewFile({
      assistantProjectOid: assistantProject.oid,
      fileName: file.fileName,
      validated
    });

    let event = {
      assistantProject: { id: assistantProject.id },
      file: {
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

    await Fabric.fire('assistant.project.file.created:before', event);

    return await withTransaction(async tx => {
      let current = await tx.productAssistantProject.findFirst({
        where: productAssistantProjectAccessService.projectWhere(d)
      });
      if (!current) {
        throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
      }

      let finalPlan = await this.planNewFile({
        assistantProjectOid: assistantProject.oid,
        fileName: file.fileName,
        validated
      });

      await registerFileReference({
        project: d.project,
        instance: d.instance,
        actor: d.actor,
        file,
        entityType: projectFileReferenceEntityType,
        entityId: id
      });

      let projectFile = await tx.productAssistantProjectFile.create({
        data: {
          id,
          kind: validated.kind,
          name: finalPlan.name,
          mediaType: validated.mediaType,
          byteSize: validated.byteSize,
          sha256,
          assistantProjectOid: assistantProject.oid,
          fileOid: file.oid,
          createdByResourceActorOid: d.actor.oid
        },
        include: projectFileInclude
      });

      await Fabric.fire('assistant.project.file.created:after', {
        ...event,
        ...toEventPayload({ assistantProjectId: assistantProject.id, projectFile })
      });

      return projectFile;
    });
  }

  async list(d: Scope) {
    let assistantProject = await this.getProject(d);

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.productAssistantProjectFile.findMany({
            ...opts,
            where: { assistantProjectOid: assistantProject.oid },
            include: projectFileInclude
          })
      )
    );
  }

  async get(d: Scope & { projectFileId: string }) {
    let assistantProject = await this.getProject(d);

    let projectFile = await db.productAssistantProjectFile.findFirst({
      where: { id: d.projectFileId, assistantProjectOid: assistantProject.oid },
      include: projectFileInclude
    });
    if (!projectFile) {
      throw new ServiceError(notFoundError('assistant_project_file', d.projectFileId));
    }

    return projectFile;
  }

  async getWithContent(
    d: Scope & { projectFileId: string }
  ): Promise<ProductAssistantProjectFileWithContent> {
    let projectFile = await this.get(d);
    let bytes = await this.loadContent({ projectFile });

    return {
      projectFile,
      content: encodeAttachmentContent({ kind: projectFile.kind, bytes })
    };
  }

  async loadContent(d: { projectFile: Pick<ProductAssistantProjectFileRecord, 'file'> }) {
    return await loadAttachmentBytes({ file: d.projectFile.file });
  }

  async delete(d: Scope & { auditScope: AuditScope; projectFileId: string }) {
    let projectFile = await this.get(d);

    let event = {
      ...toEventPayload({ assistantProjectId: d.assistantProjectId, projectFile }),
      actor: d.actor,
      auditScope: d.auditScope
    };

    await Fabric.fire('assistant.project.file.deleted:before', event);

    await withTransaction(async tx => {
      await tx.productAssistantProjectFile.deleteMany({ where: { oid: projectFile.oid } });

      await releaseFileReference({
        entityType: projectFileReferenceEntityType,
        entityId: projectFile.id
      });

      await Fabric.fire('assistant.project.file.deleted:after', event);
    });

    await deleteRegisteredFileQuietly({ file: projectFile.file, auditScope: d.auditScope });

    return projectFile;
  }
}

export let productAssistantProjectFileService = Service.create(
  'productAssistantProjectFileService',
  () => new ProductAssistantProjectFileServiceImpl()
).build();
