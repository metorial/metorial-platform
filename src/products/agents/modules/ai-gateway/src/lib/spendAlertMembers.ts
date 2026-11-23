import { badRequestError, ServiceError } from '@lowerdeck/error';
import { db, type Organization, type OrganizationMemberRole } from '@metorial/db';

export type AiGatewayAlertMember = {
  id: string;
  name: string;
  email: string;
  role: OrganizationMemberRole;
};

export class AiGatewayAlertMemberLookup {
  constructor(private readonly members: Map<string, AiGatewayAlertMember>) {}

  list(ids: string[]) {
    return ids.flatMap(id => {
      let member = this.members.get(id);
      return member ? [member] : [];
    });
  }
}

let activeMembers = (organization: Pick<Organization, 'oid'>) => ({
  organizationOid: organization.oid,
  status: 'active' as const,
  user: { type: { not: 'system' as const } }
});

export let findAlertMembers = async (d: {
  organization: Pick<Organization, 'oid'>;
  memberIds: string[];
}) => {
  let ids = [...new Set(d.memberIds)];
  let members = ids.length
    ? await db.organizationMember.findMany({
        where: { ...activeMembers(d.organization), id: { in: ids } },
        include: { user: true }
      })
    : [];

  return new AiGatewayAlertMemberLookup(
    new Map(
      members.map(member => [
        member.id,
        { id: member.id, name: member.user.name, email: member.user.email, role: member.role }
      ])
    )
  );
};

export let assertAlertMembers = async (d: {
  organization: Pick<Organization, 'oid'>;
  memberIds: string[] | undefined;
}) => {
  if (!d.memberIds?.length) return;

  let lookup = await findAlertMembers({
    organization: d.organization,
    memberIds: d.memberIds
  });
  let found = new Set(lookup.list(d.memberIds).map(member => member.id));
  let unknown = [...new Set(d.memberIds.filter(id => !found.has(id)))];

  if (unknown.length) {
    throw new ServiceError(
      badRequestError({
        message: `These ids are not members of the organization: ${unknown.join(', ')}.`
      })
    );
  }
};

// Admins are read at send time, so a promotion or demotion after the alert was created counts.
export let resolveAlertRecipientIds = async (d: {
  organization: Pick<Organization, 'oid'>;
  notifyAdmins: boolean;
  memberIds: string[];
}) => {
  let audiences = [
    ...(d.notifyAdmins ? [{ role: 'admin' as const }] : []),
    ...(d.memberIds.length ? [{ id: { in: [...new Set(d.memberIds)] } }] : [])
  ];
  if (!audiences.length) return [];

  let members = await db.organizationMember.findMany({
    where: { ...activeMembers(d.organization), OR: audiences },
    select: { id: true },
    orderBy: { id: 'asc' }
  });

  return [...new Set(members.map(member => member.id))];
};
