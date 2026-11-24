import { Service } from '@lowerdeck/service';
import {
  db,
  type Instance,
  type Organization,
  type OrganizationMember,
  type ResourceActor
} from '@metorial/db';
import type { SlackBlock } from '../lib/blocks';
import { getSlackErrorCode } from '../lib/slack';
import { getInstallationClient } from '../internal/installations';
import { slackLinkInclude, type SlackLinkWithRelations } from '../internal/links';

let PERMANENT_ERROR_CODES = new Set([
  'account_inactive',
  'app_uninstalled',
  'cannot_dm_bot',
  'channel_not_found',
  'invalid_auth',
  'is_archived',
  'missing_scope',
  'not_authed',
  'token_expired',
  'token_revoked',
  'user_disabled',
  'user_not_found',
  'user_not_visible'
]);

export type SlackSendResult =
  | { status: 'sent'; channelId: string; ts: string | null }
  | { status: 'no_link' }
  | { status: 'failed'; retryable: boolean; error: string };

let linkOrder = [
  { lastUsedAt: { sort: 'desc', nulls: 'last' } },
  { createdAt: 'desc' }
] as const;

let activeLinkWhere = {
  status: 'active',
  installation: { status: 'active' }
} as const;

class SlackMessageServiceImpl {
  async sendToActor(d: {
    instance: Instance;
    actor: ResourceActor;
    text?: string;
    blocks?: SlackBlock[];
  }): Promise<{ sent: boolean }> {
    if (!d.text && !d.blocks?.length) return { sent: false };

    let link = await db.slackLink.findFirst({
      where: {
        ...activeLinkWhere,
        instanceOid: d.instance.oid,
        resourceActorOid: d.actor.oid
      },
      include: slackLinkInclude,
      orderBy: [...linkOrder]
    });
    if (!link) return { sent: false };

    let result = await this.post({ link, text: d.text, blocks: d.blocks });
    if (result.status == 'failed') console.warn('[slack] failed to send direct message', result);

    return { sent: result.status == 'sent' };
  }

  /**
   * A member can link the same Slack account in several instances of an organization.
   * The message goes to one Slack account (the most recently used), once.
   */
  async sendToMember(d: {
    organization: Pick<Organization, 'oid'>;
    member: Pick<OrganizationMember, 'oid'>;
    text: string;
    blocks?: SlackBlock[];
  }): Promise<SlackSendResult> {
    let link = await db.slackLink.findFirst({
      where: {
        ...activeLinkWhere,
        organizationOid: d.organization.oid,
        organizationMemberOid: d.member.oid
      },
      include: slackLinkInclude,
      orderBy: [...linkOrder]
    });
    if (!link) return { status: 'no_link' };

    return await this.post({ link, text: d.text, blocks: d.blocks });
  }

  async hasMemberLink(d: {
    organization: Pick<Organization, 'oid'>;
    member: Pick<OrganizationMember, 'oid'>;
  }) {
    let link = await db.slackLink.findFirst({
      where: {
        ...activeLinkWhere,
        organizationOid: d.organization.oid,
        organizationMemberOid: d.member.oid
      },
      select: { oid: true }
    });

    return !!link;
  }

  private async post(d: {
    link: SlackLinkWithRelations;
    text?: string;
    blocks?: SlackBlock[];
  }): Promise<SlackSendResult> {
    try {
      let client = await getInstallationClient(d.link.installation);

      let response = await client.chat.postMessage({
        channel: d.link.slackUserId,
        text: d.text ?? '',
        ...(d.blocks?.length ? { blocks: d.blocks as any } : {})
      });

      return {
        status: 'sent',
        channelId: response.channel ?? d.link.slackUserId,
        ts: response.ts ?? null
      };
    } catch (error) {
      let code = getSlackErrorCode(error);

      return {
        status: 'failed',
        retryable: !code || !PERMANENT_ERROR_CODES.has(code),
        error: code ?? (error instanceof Error ? error.message : 'unknown_error')
      };
    }
  }
}

export let slackMessageService = Service.create(
  'slackMessageService',
  () => new SlackMessageServiceImpl()
).build();
