import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { generatePlainId } from '@lowerdeck/id';
import { Service } from '@lowerdeck/service';
import { createAuditScope, type AuditScope } from '@metorial/audit-scope';
import {
  db,
  ID,
  type Organization,
  type OrganizationActor,
  type OrganizationMember,
  type SlackInstallation
} from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { createCellScopedState } from '../lib/actions';
import { getAppUrl, getOrganizationSettingsUrl, slackBotScopes } from '../lib/config';
import { encryptBotToken } from '../lib/crypto';
import { buildSlackInstallUrl, exchangeSlackInstallCode } from '../lib/oidc';
import { slackRedis } from '../lib/redis';
import { createSlackClient } from '../lib/slack';
import { syncInstallationToGlobal } from '../internal/installations';
import { slackLinkInclude, slackSystemContext, syncLinkToGlobal } from '../internal/links';

let installationInclude = {
  organization: true,
  installedByMember: { include: { actor: true } }
} as const;

let STATE_TTL_SECONDS = 10 * 60;

type InstallState = {
  organizationId: string;
  organizationActorId: string;
  returnTo: string;
};

type DisconnectReason = 'disconnected' | 'uninstalled' | 'revoked';

let toAuditInstallation = (installation: SlackInstallation) => ({
  id: installation.id,
  slackTeamId: installation.slackTeamId,
  slackTeamName: installation.slackTeamName,
  scopes: installation.scopes
});

let invalidState = () =>
  new ServiceError(
    badRequestError({
      message: 'This Slack installation link has expired. Start the installation again.',
      code: 'invalid_slack_state'
    })
  );

class SlackInstallationServiceImpl {
  async startInstall(d: {
    organization: Organization;
    member: OrganizationMember & { actor: OrganizationActor };
  }) {
    let state = createCellScopedState(generatePlainId(32));
    await slackRedis.setJson(
      `install:${state}`,
      {
        organizationId: d.organization.id,
        organizationActorId: d.member.actor.id,
        returnTo: getOrganizationSettingsUrl(d.organization)
      } satisfies InstallState,
      STATE_TTL_SECONDS
    );

    return { url: buildSlackInstallUrl({ state, scopes: slackBotScopes }) };
  }

  async getCallbackRedirect(d: { code?: string; state?: string; error?: string }) {
    let pending = d.state
      ? await slackRedis.getJson<InstallState>(`install:${d.state}`)
      : null;
    if (!pending || !d.state) return `${getAppUrl()}/`;

    let target = new URL(pending.returnTo);
    target.searchParams.set('state', d.state);
    if (d.error || !d.code) target.searchParams.set('error', d.error ?? 'cancelled');
    else target.searchParams.set('code', d.code);

    return target.toString();
  }

  async completeInstall(d: {
    organization: Organization;
    member: OrganizationMember & { actor: OrganizationActor };
    auditScope: AuditScope;
    code: string;
    state: string;
  }) {
    let pending = await slackRedis.takeJson<InstallState>(`install:${d.state}`);
    if (
      !pending ||
      pending.organizationId != d.organization.id ||
      pending.organizationActorId != d.member.actor.id
    ) {
      throw invalidState();
    }

    let result = await exchangeSlackInstallCode({ code: d.code });
    if (result.isEnterpriseInstall) {
      throw new ServiceError(
        badRequestError({
          message:
            'Install Metorial into a single Slack workspace. Organization-wide Enterprise Grid installs are not supported.'
        })
      );
    }

    await Fabric.fire('slack.installation.created:before', {
      organization: d.organization,
      slackTeamId: result.teamId,
      auditScope: d.auditScope
    });

    let existing = await db.slackInstallation.findUnique({
      where: {
        organizationOid_slackTeamId: {
          organizationOid: d.organization.oid,
          slackTeamId: result.teamId
        }
      }
    });

    let id = existing?.id ?? (await ID.generateId('slackInstallation'));
    let encryptedBotToken = await encryptBotToken({
      installationId: id,
      token: result.botToken
    });

    let data = {
      status: 'active' as const,
      slackTeamName: result.teamName,
      slackEnterpriseId: result.enterpriseId,
      slackAppId: result.appId,
      slackBotUserId: result.botUserId,
      scopes: result.scopes,
      encryptedBotToken,
      installedByMemberOid: d.member.oid,
      disconnectedAt: null
    };

    let installation = existing
      ? await db.slackInstallation.update({
          where: { oid: existing.oid },
          data,
          include: installationInclude
        })
      : await db.slackInstallation.create({
          data: {
            id,
            slackTeamId: result.teamId,
            organizationOid: d.organization.oid,
            ...data
          },
          include: installationInclude
        });

    try {
      let auth = await createSlackClient(result.botToken).auth.test();
      if (auth.bot_id) {
        installation = await db.slackInstallation.update({
          where: { oid: installation.oid },
          data: { slackBotId: auth.bot_id },
          include: installationInclude
        });
      }
    } catch {}

    await syncInstallationToGlobal(installation);
    await this.syncInstallationLinks(installation);

    await Fabric.fire('slack.installation.created:after', {
      organization: d.organization,
      installation: toAuditInstallation(installation),
      auditScope: d.auditScope
    });

    return installation;
  }

  async listInstallations(d: { organization: Organization }) {
    return await db.slackInstallation.findMany({
      where: { organizationOid: d.organization.oid, status: 'active' },
      include: { installedByMember: { include: { actor: true } } },
      orderBy: { createdAt: 'asc' }
    });
  }

  async getInstallation(d: { organization: Organization; installationId: string }) {
    let installation = await db.slackInstallation.findFirst({
      where: { organizationOid: d.organization.oid, id: d.installationId },
      include: { installedByMember: { include: { actor: true } } }
    });
    if (!installation) {
      throw new ServiceError(notFoundError('slack_installation', d.installationId));
    }

    return installation;
  }

  async disconnect(d: {
    organization: Organization;
    installation: SlackInstallation;
    auditScope: AuditScope;
  }) {
    return await this.deactivate({
      organization: d.organization,
      installation: d.installation,
      reason: 'disconnected',
      auditScope: d.auditScope
    });
  }

  async markTeamInactive(d: { slackTeamId: string; reason: 'uninstalled' | 'revoked' }) {
    let installations = await db.slackInstallation.findMany({
      where: { slackTeamId: d.slackTeamId, status: 'active' },
      include: { organization: true }
    });

    for (let installation of installations) {
      await this.deactivate({
        organization: installation.organization,
        installation,
        reason: d.reason,
        auditScope: createAuditScope({
          organization: installation.organization,
          actor: { type: 'system', id: 'slack' },
          context: slackSystemContext
        })
      });
    }
  }

  private async deactivate(d: {
    organization: Organization;
    installation: SlackInstallation;
    reason: DisconnectReason;
    auditScope: AuditScope;
  }) {
    if (d.installation.status != 'active') {
      return await db.slackInstallation.findUniqueOrThrow({
        where: { oid: d.installation.oid },
        include: installationInclude
      });
    }

    await Fabric.fire('slack.installation.disconnected:before', {
      organization: d.organization,
      installation: toAuditInstallation(d.installation),
      auditScope: d.auditScope
    });

    let installation = await db.slackInstallation.update({
      where: { oid: d.installation.oid },
      data: {
        status: d.reason,
        encryptedBotToken: '',
        disconnectedAt: new Date()
      },
      include: installationInclude
    });

    await syncInstallationToGlobal(installation);
    await this.syncInstallationLinks(installation);

    await Fabric.fire('slack.installation.disconnected:after', {
      organization: d.organization,
      installation: toAuditInstallation(installation),
      reason: d.reason,
      auditScope: d.auditScope
    });

    return installation;
  }

  private async syncInstallationLinks(installation: SlackInstallation) {
    let links = await db.slackLink.findMany({
      where: { installationOid: installation.oid, status: 'active' },
      include: slackLinkInclude
    });

    for (let link of links) await syncLinkToGlobal(link);
  }
}

export let slackInstallationService = Service.create(
  'slackInstallationService',
  () => new SlackInstallationServiceImpl()
).build();
