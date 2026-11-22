import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  ProductAssistant,
  ProductAssistantWriteApproval,
  ResourceActor
} from '@metorial/db';
import { db, ID, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';

export type ProductAssistantActorPreferenceValue = {
  writeApproval: ProductAssistantWriteApproval;
  updatedAt: Date | null;
};

let defaultWriteApproval: ProductAssistantWriteApproval = 'ask';

class ProductAssistantActorPreferenceServiceImpl {
  async get(d: {
    assistant: ProductAssistant;
    actor: ResourceActor;
  }): Promise<ProductAssistantActorPreferenceValue> {
    let preference = await db.productAssistantActorPreference.findFirst({
      where: {
        assistantOid: d.assistant.oid,
        resourceActorOid: d.actor.oid
      }
    });

    return {
      writeApproval: preference?.writeApproval ?? defaultWriteApproval,
      updatedAt: preference?.updatedAt ?? null
    };
  }

  async update(d: {
    assistant: ProductAssistant;
    actor: ResourceActor;
    writeApproval: ProductAssistantWriteApproval;
    auditScope: AuditScope;
  }): Promise<ProductAssistantActorPreferenceValue> {
    return await withTransaction(async tx => {
      let owner = {
        assistantOid: d.assistant.oid,
        resourceActorOid: d.actor.oid
      };

      let previous = await tx.productAssistantActorPreference.findFirst({ where: owner });
      let previousWriteApproval = previous?.writeApproval ?? defaultWriteApproval;

      await Fabric.fire('assistant.preference.updated:before', {
        assistant: d.assistant,
        actor: d.actor,
        input: { writeApproval: d.writeApproval },
        auditScope: d.auditScope
      });

      let preference = await tx.productAssistantActorPreference.upsert({
        where: { assistantOid_resourceActorOid: owner },
        create: {
          id: await ID.generateId('productAssistantActorPreference'),
          writeApproval: d.writeApproval,
          ...owner
        },
        update: { writeApproval: d.writeApproval }
      });

      await Fabric.fire('assistant.preference.updated:after', {
        assistant: d.assistant,
        actor: d.actor,
        preference: { ...preference, assistant: d.assistant },
        previousWriteApproval,
        auditScope: d.auditScope
      });

      return {
        writeApproval: preference.writeApproval,
        updatedAt: preference.updatedAt
      };
    });
  }
}

export let productAssistantActorPreferenceService = Service.create(
  'productAssistantActorPreferenceService',
  () => new ProductAssistantActorPreferenceServiceImpl()
).build();
