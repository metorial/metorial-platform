import type { AuditScope } from '@metorial/audit-scope';
import { resolveConsumerProfileAccess } from '@metorial/consumer-auth';
import type { Context } from '@metorial/context';
import { resolveResourceAuthorization } from '@metorial/module-access';
import type { AssistantAccess } from '@metorial/module-product-assistant';
import { resourceActorService } from '@metorial/module-resource-actor';
import {
  getLinkAuditScope,
  getLinkRevocationReason,
  revokeLink,
  slackSystemContext,
  type SlackLinkWithRelations
} from '@metorial/module-slack';

export type SlackLinkAccess = {
  link: SlackLinkWithRelations;
  project: SlackLinkWithRelations['instance']['project'];
  instance: SlackLinkWithRelations['instance'];
  organization: SlackLinkWithRelations['organization'];
  actor: SlackLinkWithRelations['resourceActor'];
  access: AssistantAccess;
  auditScope: AuditScope;
};

export type ResolveLinkAccessResult =
  | { type: 'ok'; value: SlackLinkAccess }
  | { type: 'revoked'; reason: string }
  | { type: 'assistant_disabled'; reducedSubprocessors: boolean };

export let resolveLinkAccess = async (d: {
  link: SlackLinkWithRelations;
  context?: Context;
}): Promise<ResolveLinkAccessResult> => {
  let { link } = d;
  if (link.status != 'active')
    return { type: 'revoked', reason: link.revokedReason ?? 'revoked' };

  let reason = getLinkRevocationReason(link);
  if (reason) {
    await revokeLink({ link, reason });
    return { type: 'revoked', reason };
  }

  let project = link.instance.project;
  if (!project.assistantEnabled || project.reducedSubprocessors) {
    return { type: 'assistant_disabled', reducedSubprocessors: project.reducedSubprocessors };
  }

  let context = d.context ?? slackSystemContext;

  if (link.organizationMember) {
    let organizationActor = link.organizationMember.actor;
    let actor = await resourceActorService.getOrEnsureOrganizationActor({
      project,
      organizationActor
    });
    let { authorization } = await resolveResourceAuthorization({
      project,
      instance: link.instance,
      resourceActor: actor,
      member: { actor: organizationActor }
    });
    let auditScope = getLinkAuditScope(link, context);

    return {
      type: 'ok',
      value: {
        link,
        project,
        instance: link.instance,
        organization: link.organization,
        actor,
        auditScope,
        access: {
          authorization,
          auditScope,
          accessTags: undefined,
          defaultPermissions: ['content_read', 'content_write'],
          overridePermissions: true
        }
      }
    };
  }

  let consumerProfile = link.consumerProfile!;
  let consumerAccess = await resolveConsumerProfileAccess({
    consumerProfile,
    organization: link.organization,
    project,
    instance: link.instance,
    context
  });
  let { authorization } = await resolveResourceAuthorization({
    project,
    instance: link.instance,
    resourceActor: consumerAccess.resourceActor,
    consumerProfile,
    accessTags: consumerAccess.accessTags
  });

  return {
    type: 'ok',
    value: {
      link,
      project,
      instance: link.instance,
      organization: link.organization,
      actor: consumerAccess.resourceActor,
      auditScope: consumerAccess.auditScope,
      access: {
        authorization,
        auditScope: consumerAccess.auditScope,
        accessTags: authorization.type == 'restricted' ? consumerAccess.accessTags : undefined
      }
    }
  };
};
