import {
  badRequestError,
  forbiddenError,
  notFoundError,
  preconditionFailedError,
  ServiceError
} from '@lowerdeck/error';
import { generatePlainId } from '@lowerdeck/id';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import {
  db,
  ID,
  type Instance,
  type OrganizationActor,
  type OrganizationMember,
  type ResourceActor,
  type User
} from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { slackGlobalRepository } from '@metorial/multi-region';
import { createCellScopedState } from '../lib/actions';
import { linkedConfirmationBlocks } from '../lib/blocks';
import { getCurrentInstancePageUrl, getInstancePageUrl, slackOidcScopes } from '../lib/config';
import { verifyConnectHint, type SlackConnectHint } from '../lib/crypto';
import { buildSlackOidcAuthorizeUrl, exchangeSlackOidcCode } from '../lib/oidc';
import { getSlackHost } from '../lib/host';
import { slackRedis } from '../lib/redis';
import { getInstallationClient, getSlackOrganizationConfig } from '../internal/installations';
import {
  consumerProfileInclude,
  getLinkLabel,
  revokeLink,
  slackLinkInclude,
  syncLinkToGlobal,
  toAuditLink,
  type ConsumerProfileFull,
  type SlackLinkWithRelations
} from '../internal/links';
import { slackHomeService } from './home';

let STATE_TTL_SECONDS = 10 * 60;

type LinkState = {
  instanceId: string;
  resourceActorId: string;
  surface: 'member' | 'consumer';
  nonce: string;
  returnTo: string;
  hint: SlackConnectHint | null;
};

type SlackLinkOwner =
  | {
      surface: 'member';
      member: OrganizationMember & { actor: OrganizationActor; user: User };
    }
  | {
      surface: 'consumer';
      consumerProfile: ConsumerProfileFull;
    };

let invalidState = () =>
  new ServiceError(
    badRequestError({
      message: 'This Slack sign-in has expired. Start connecting again.',
      code: 'invalid_slack_state'
    })
  );

let normalizeEmail = (email: string | null | undefined) => email?.trim().toLowerCase() || null;

class SlackLinkServiceImpl {
  async listAvailableInstallations(d: { instance: Instance }) {
    return await db.slackInstallation.findMany({
      where: { organizationOid: d.instance.organizationOid, status: 'active' },
      include: { installedByMember: { include: { actor: true } } },
      orderBy: { createdAt: 'asc' }
    });
  }

  async startLink(d: { instance: Instance; actor: ResourceActor; hint?: string | null }) {
    let owner = await this.getOwner(d);
    let hint = d.hint ? await verifyConnectHint(d.hint) : null;

    let installations = await this.listAvailableInstallations({ instance: d.instance });
    let installation = hint
      ? installations.find(installation => installation.slackTeamId == hint.teamId)
      : installations.length == 1
        ? installations[0]
        : undefined;

    if (!installations.length || (hint && !installation)) {
      throw new ServiceError(
        preconditionFailedError({
          message: hint
            ? "Your organization hasn't added Metorial to that Slack workspace yet. Ask an organization admin to install it."
            : "Your organization hasn't added Metorial to Slack yet. Ask an organization admin to install it.",
          code: 'slack_not_installed'
        })
      );
    }

    let returnTo: string;
    if (owner.surface == 'member') {
      returnTo = getInstancePageUrl(d.instance);
    } else {
      let portal = owner.consumerProfile.surface.portal;
      if (!portal) {
        throw new ServiceError(
          badRequestError({
            message: 'Slack can only be connected from a portal.',
            code: 'slack_portal_required'
          })
        );
      }

      returnTo = await getSlackHost().getPortalPageUrl({ portal, path: 'slack' });
    }

    let state = createCellScopedState(generatePlainId(32));
    let nonce = generatePlainId(32);

    await slackRedis.setJson(
      `link:${state}`,
      {
        instanceId: d.instance.id,
        resourceActorId: d.actor.id,
        surface: owner.surface,
        nonce,
        returnTo,
        hint
      } satisfies LinkState,
      STATE_TTL_SECONDS
    );

    return {
      url: buildSlackOidcAuthorizeUrl({
        state,
        nonce,
        teamId: installation?.slackTeamId,
        scopes: slackOidcScopes
      })
    };
  }

  async getCallbackRedirect(d: { code?: string; state?: string; error?: string }) {
    let pending = d.state ? await slackRedis.getJson<LinkState>(`link:${d.state}`) : null;
    if (!pending || !d.state) {
      return getCurrentInstancePageUrl({ error: 'expired' });
    }

    let target = new URL(pending.returnTo);
    target.searchParams.set('instance_id', pending.instanceId);
    target.searchParams.set('state', d.state);
    if (d.error || !d.code) target.searchParams.set('error', d.error ?? 'cancelled');
    else target.searchParams.set('code', d.code);

    return target.toString();
  }

  async completeLink(d: {
    instance: Instance;
    actor: ResourceActor;
    auditScope: AuditScope;
    code: string;
    state: string;
  }) {
    let owner = await this.getOwner(d);
    let pending = await slackRedis.takeJson<LinkState>(`link:${d.state}`);
    if (
      !pending ||
      pending.instanceId != d.instance.id ||
      pending.resourceActorId != d.actor.id ||
      pending.surface != owner.surface
    ) {
      throw invalidState();
    }

    let identity = await exchangeSlackOidcCode({ code: d.code, nonce: pending.nonce });

    if (
      pending.hint &&
      (pending.hint.teamId != identity.teamId || pending.hint.userId != identity.userId)
    ) {
      throw new ServiceError(
        badRequestError({
          message:
            'You signed in to a different Slack account than the one that asked to connect. Sign in with that Slack account instead.',
          code: 'slack_account_mismatch'
        })
      );
    }

    let installation = await db.slackInstallation.findFirst({
      where: {
        organizationOid: d.instance.organizationOid,
        slackTeamId: identity.teamId,
        status: 'active'
      }
    });
    if (!installation) {
      throw new ServiceError(
        preconditionFailedError({
          message:
            "Your organization hasn't added Metorial to this Slack workspace. Ask an organization admin to install it.",
          code: 'slack_not_installed'
        })
      );
    }

    let organization = await db.organization.findUniqueOrThrow({
      where: { oid: d.instance.organizationOid }
    });
    let config = await getSlackOrganizationConfig(organization);

    if (config.assistant.requireMatchingEmail) {
      let metorialEmail =
        owner.surface == 'member'
          ? owner.member.user.email
          : (owner.consumerProfile.consumer.user?.email ??
            owner.consumerProfile.consumer.email);

      if (
        !identity.emailVerified ||
        !normalizeEmail(identity.email) ||
        normalizeEmail(identity.email) != normalizeEmail(metorialEmail)
      ) {
        throw new ServiceError(
          badRequestError({
            message:
              'Your Slack email address does not match your Metorial account. Your organization requires them to match.',
            code: 'slack_email_mismatch'
          })
        );
      }
    }

    await Fabric.fire('slack.link.created:before', {
      instance: d.instance,
      actor: d.actor,
      slackTeamId: identity.teamId,
      slackUserId: identity.userId,
      auditScope: d.auditScope
    });

    let activeKey = `${identity.teamId}:${identity.userId}:${d.actor.id}`;
    let data = {
      status: 'active' as const,
      surface: owner.surface,
      slackUserName: identity.name,
      slackEmail: identity.email,
      installationOid: installation.oid,
      organizationMemberOid: owner.surface == 'member' ? owner.member.oid : null,
      consumerProfileOid: owner.surface == 'consumer' ? owner.consumerProfile.oid : null,
      revokedAt: null,
      revokedReason: null
    };

    let existing = await db.slackLink.findUnique({ where: { activeKey } });
    let link = existing
      ? await db.slackLink.update({
          where: { oid: existing.oid },
          data,
          include: slackLinkInclude
        })
      : await db.slackLink.create({
          data: {
            id: await ID.generateId('slackLink'),
            slackTeamId: identity.teamId,
            slackUserId: identity.userId,
            activeKey,
            organizationOid: organization.oid,
            instanceOid: d.instance.oid,
            resourceActorOid: d.actor.oid,
            ...data
          },
          include: slackLinkInclude
        });

    await syncLinkToGlobal(link);
    await slackGlobalRepository.selectUserLink({
      slackTeamId: link.slackTeamId,
      slackUserId: link.slackUserId,
      linkId: link.id
    });

    await Fabric.fire('slack.link.created:after', {
      instance: d.instance,
      actor: d.actor,
      link: toAuditLink(link),
      auditScope: d.auditScope
    });

    await this.sendConfirmation({
      link,
      replay: pending.hint?.replay ?? null
    }).catch(error => console.warn('[slack] failed to confirm link in Slack', error));

    return link;
  }

  async listLinks(d: { instance: Instance; actor: ResourceActor }) {
    return await db.slackLink.findMany({
      where: { instanceOid: d.instance.oid, resourceActorOid: d.actor.oid, status: 'active' },
      include: slackLinkInclude,
      orderBy: { createdAt: 'asc' }
    });
  }

  async getLink(d: { instance: Instance; actor: ResourceActor; linkId: string }) {
    let link = await db.slackLink.findFirst({
      where: {
        id: d.linkId,
        instanceOid: d.instance.oid,
        resourceActorOid: d.actor.oid,
        status: 'active'
      },
      include: slackLinkInclude
    });
    if (!link) throw new ServiceError(notFoundError('slack_link', d.linkId));

    return link;
  }

  async revoke(d: { link: SlackLinkWithRelations; auditScope?: AuditScope; reason?: string }) {
    let link = await revokeLink({
      link: d.link,
      reason: d.reason ?? 'disconnected',
      auditScope: d.auditScope
    });

    await slackHomeService
      .publish({ slackTeamId: link.slackTeamId, slackUserId: link.slackUserId })
      .catch(() => {});

    return link;
  }

  private async getOwner(d: {
    instance: Instance;
    actor: ResourceActor;
  }): Promise<SlackLinkOwner> {
    if (d.actor.organizationActorOid) {
      let member = await db.organizationMember.findFirst({
        where: {
          actorOid: d.actor.organizationActorOid,
          organizationOid: d.instance.organizationOid,
          status: 'active'
        },
        include: { actor: true, user: true }
      });
      if (member) return { surface: 'member', member };
    }

    if (d.actor.consumerProfileOid) {
      let consumerProfile = await db.consumerProfile.findFirst({
        where: { oid: d.actor.consumerProfileOid },
        include: consumerProfileInclude
      });
      if (consumerProfile) return { surface: 'consumer', consumerProfile };
    }

    throw new ServiceError(
      forbiddenError({
        message: 'Only organization members and portal users can connect Slack.',
        code: 'slack_actor_not_supported'
      })
    );
  }

  private async sendConfirmation(d: { link: SlackLinkWithRelations; replay: string | null }) {
    let client = await getInstallationClient(d.link.installation);

    await client.chat.postMessage({
      channel: d.link.slackUserId,
      text: `You're connected as ${getLinkLabel(d.link)}.`,
      blocks: linkedConfirmationBlocks({
        label: getLinkLabel(d.link),
        replay: d.replay
      }) as any
    });

    await slackHomeService.publish({
      slackTeamId: d.link.slackTeamId,
      slackUserId: d.link.slackUserId
    });
  }
}

export let slackLinkService = Service.create(
  'slackLinkService',
  () => new SlackLinkServiceImpl()
).build();
