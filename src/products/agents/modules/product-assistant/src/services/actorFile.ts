import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  ProductAssistant,
  ProductAssistantActorFile,
  ProductAssistantActorFileArea,
  ResourceActor
} from '@metorial/db';
import { db, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';

export type ProductAssistantActorFileRecord = Omit<ProductAssistantActorFile, 'content'> & {
  content?: Uint8Array;
};

let listOmit = { content: true } as const;

class ProductAssistantActorFileServiceImpl {
  async list(d: {
    assistant: ProductAssistant;
    actor: ResourceActor;
    area?: ProductAssistantActorFileArea;
  }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.productAssistantActorFile.findMany({
            ...opts,
            where: {
              assistantOid: d.assistant.oid,
              resourceActorOid: d.actor.oid,
              area: d.area
            },
            omit: listOmit
          })
      )
    );
  }

  async get(d: { assistant: ProductAssistant; actor: ResourceActor; fileId: string }) {
    let file = await db.productAssistantActorFile.findFirst({
      where: {
        id: d.fileId,
        assistantOid: d.assistant.oid,
        resourceActorOid: d.actor.oid
      }
    });
    if (!file) throw new ServiceError(notFoundError('assistant_file', d.fileId));

    return file;
  }

  async delete(d: {
    assistant: ProductAssistant;
    actor: ResourceActor;
    fileId: string;
    auditScope: AuditScope;
  }) {
    let file = await db.productAssistantActorFile.findFirst({
      where: {
        id: d.fileId,
        assistantOid: d.assistant.oid,
        resourceActorOid: d.actor.oid
      },
      omit: listOmit
    });
    if (!file) throw new ServiceError(notFoundError('assistant_file', d.fileId));

    await withTransaction(async tx => {
      await Fabric.fire('assistant.file.deleted:before', {
        assistant: d.assistant,
        actor: d.actor,
        file: { ...file, assistant: d.assistant },
        auditScope: d.auditScope
      });

      await tx.productAssistantActorFile.deleteMany({ where: { oid: file.oid } });

      await Fabric.fire('assistant.file.deleted:after', {
        assistant: d.assistant,
        actor: d.actor,
        file: { ...file, assistant: d.assistant },
        auditScope: d.auditScope
      });
    });

    return file;
  }
}

export let productAssistantActorFileService = Service.create(
  'productAssistantActorFileService',
  () => new ProductAssistantActorFileServiceImpl()
).build();
