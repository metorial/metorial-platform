import type { Prisma } from '@metorial/db';
import { withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';

let deleteActorData = async (resourceActor: Prisma.ResourceActorWhereInput) =>
  await withTransaction(async tx => {
    await tx.productAssistantScopedFile.deleteMany({
      where: { area: 'personal_memories', resourceActor }
    });
    await tx.productAssistantActorPreference.deleteMany({ where: { resourceActor } });
  });

Fabric.listen('organization.member.deleted:after', async ({ member }) => {
  await deleteActorData({ organizationActorOid: member.actor.oid });
});

Fabric.listen('consumer.profile.deleted:after', async ({ consumerProfile }) => {
  await deleteActorData({ consumerProfileOid: consumerProfile.oid });
});
