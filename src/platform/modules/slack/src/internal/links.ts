import { createAuditScope, type AuditScope } from '@metorial/audit-scope';
import type { Context } from '@metorial/context';
import { db, type Prisma } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { slackGlobalRepository } from '@metorial/multi-region';
import { getSlackFeatures } from '../lib/features';

export let slackSystemContext: Context = { ip: '0.0.0.0', ua: 'Metorial Slack' };

export let consumerProfileInclude = {
  consumer: { include: { user: true } },
  resourceActors: true,
  surface: { include: { portal: true } }
} satisfies Prisma.ConsumerProfileInclude;

export type ConsumerProfileFull = Prisma.ConsumerProfileGetPayload<{
  include: typeof consumerProfileInclude;
}>;

export let slackLinkInclude = {
  installation: true,
  organization: true,
  instance: { include: { project: true } },
  resourceActor: true,
  organizationMember: { include: { actor: true } },
  consumerProfile: { include: consumerProfileInclude }
} satisfies Prisma.SlackLinkInclude;

export type SlackLinkWithRelations = Prisma.SlackLinkGetPayload<{
  include: typeof slackLinkInclude;
}>;

export let getLinkLabel = (link: SlackLinkWithRelations) => {
  let actorName =
    link.organizationMember?.actor.name ??
    link.consumerProfile?.name ??
    link.resourceActor.name;

  return `${actorName} · ${link.organization.name} / ${link.instance.name}`;
};

export let getLinkAuditScope = (
  link: SlackLinkWithRelations,
  context = slackSystemContext
) => {
  if (link.organizationMember) {
    return createAuditScope({
      organization: link.organization,
      instance: link.instance,
      organizationActor: link.organizationMember.actor,
      actor: { type: 'org_actor', id: link.organizationMember.actor.id },
      context
    });
  }

  if (link.consumerProfile) {
    return createAuditScope({
      organization: link.organization,
      instance: link.instance,
      actor: { type: 'consumer_profile', id: link.consumerProfile.id },
      context
    });
  }

  return createAuditScope({
    organization: link.organization,
    instance: link.instance,
    actor: { type: 'system', id: 'slack' },
    context
  });
};

export let toAuditLink = (link: SlackLinkWithRelations) => ({
  id: link.id,
  surface: link.surface,
  slackTeamId: link.slackTeamId,
  slackUserId: link.slackUserId,
  instanceId: link.instance.id
});

let resolveImplicitFollowUps = async (link: SlackLinkWithRelations) => {
  for (let feature of getSlackFeatures()) {
    let attributes = await feature.getLinkAttributes?.(link);
    if (attributes?.implicitFollowUps !== undefined) return attributes.implicitFollowUps;
  }

  return true;
};

export let syncLinkToGlobal = async (link: SlackLinkWithRelations) => {
  let implicitFollowUps = await resolveImplicitFollowUps(link);

  await slackGlobalRepository.upsertUserLink({
    id: link.id,
    slackTeamId: link.slackTeamId,
    slackUserId: link.slackUserId,
    surface: link.surface,
    label: getLinkLabel(link),
    organizationId: link.organization.id,
    organizationName: link.organization.name,
    instanceId: link.instance.id,
    instanceName: link.instance.name,
    actorName:
      link.organizationMember?.actor.name ??
      link.consumerProfile?.name ??
      link.resourceActor.name,
    active: link.status == 'active' && link.installation.status == 'active',
    implicitFollowUps
  });
};

export let getLocalLink = async (d: { linkId: string }) =>
  await db.slackLink.findUnique({
    where: { id: d.linkId },
    include: slackLinkInclude
  });

export let revokeLink = async (d: {
  link: SlackLinkWithRelations;
  reason: string;
  auditScope?: AuditScope;
}) => {
  if (d.link.status != 'active') return d.link;

  let auditScope = d.auditScope ?? getLinkAuditScope(d.link);

  await Fabric.fire('slack.link.revoked:before', {
    link: toAuditLink(d.link),
    auditScope
  });

  let updated = await db.slackLink.update({
    where: { oid: d.link.oid },
    data: {
      status: 'revoked',
      activeKey: null,
      revokedAt: new Date(),
      revokedReason: d.reason
    },
    include: slackLinkInclude
  });

  await syncLinkToGlobal(updated);

  await Fabric.fire('slack.link.revoked:after', {
    link: toAuditLink(updated),
    reason: d.reason,
    auditScope
  });

  return updated;
};

export let getLinkRevocationReason = (link: SlackLinkWithRelations) => {
  if (link.installation.status != 'active') return 'installation_inactive';

  if (link.surface == 'member') {
    let member = link.organizationMember;
    if (!member || member.status != 'active' || member.deletedAt) return 'member_removed';
  }

  if (link.surface == 'consumer') {
    let profile = link.consumerProfile;
    if (!profile || profile.status != 'active' || profile.deletedAt) return 'consumer_removed';
  }

  return null;
};

export let touchLink = async (link: { oid: bigint }) => {
  await db.slackLink.update({
    where: { oid: link.oid },
    data: { lastUsedAt: new Date() }
  });
};
