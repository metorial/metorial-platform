import { db, type Prisma } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { revokeLink, slackLinkInclude } from '../internal/links';

let revokeLinks = async (where: Prisma.SlackLinkWhereInput, reason: string) => {
  let links = await db.slackLink.findMany({
    where: { ...where, status: 'active' },
    include: slackLinkInclude
  });

  for (let link of links) await revokeLink({ link, reason });
};

Fabric.listen('organization.member.deleted:after', async ({ member }) => {
  await revokeLinks({ organizationMemberOid: member.oid }, 'member_removed');
});

Fabric.listen('consumer.profile.updated:after', async ({ consumerProfile }) => {
  if (consumerProfile.status == 'active' && !consumerProfile.deletedAt) return;

  await revokeLinks({ consumerProfileOid: consumerProfile.oid }, 'consumer_removed');
});

Fabric.listen('consumer.profile.deleted:after', async ({ consumerProfile }) => {
  await revokeLinks({ consumerProfileOid: consumerProfile.oid }, 'consumer_removed');
});

Fabric.listen('user.deleted:after', async ({ user }) => {
  await revokeLinks({ organizationMember: { userOid: user.oid } }, 'user_deleted');
});
