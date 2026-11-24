import { Service } from '@lowerdeck/service';
import { cell } from '../cell';
import { globalDB } from '../db';

export type SlackSessionStatus = 'active' | 'processing' | 'suspended';

let FOLLOW_UP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
let IMPLICIT_WINDOW_MS = 60 * 60 * 1000;

let statusRank: Record<SlackSessionStatus, number> = {
  active: 0,
  processing: 1,
  suspended: 2
};

export let getSlackThreadKey = (d: {
  slackTeamId: string;
  slackChannelId: string;
  slackThreadTs: string;
}) => `${d.slackTeamId}:${d.slackChannelId}:${d.slackThreadTs}`;

class SlackGlobalRepositoryImpl {
  async upsertInstallationRoute(d: {
    id: string;
    slackTeamId: string;
    slackEnterpriseId: string | null;
    organizationId: string;
    active: boolean;
  }) {
    let owner = await cell;

    await globalDB.slackInstallationRoute.upsert({
      where: { id: d.id },
      create: { ...d, ownerOid: owner.oid },
      update: {
        slackTeamId: d.slackTeamId,
        slackEnterpriseId: d.slackEnterpriseId,
        organizationId: d.organizationId,
        active: d.active
      }
    });
  }

  async listInstallationCells(d: { slackTeamId: string }) {
    let routes = await globalDB.slackInstallationRoute.findMany({
      where: { slackTeamId: d.slackTeamId, active: true },
      include: { owner: true },
      orderBy: { createdAt: 'asc' }
    });

    let cells = new Map<string, (typeof routes)[number]['owner']>();
    for (let route of routes) cells.set(route.owner.identifier, route.owner);

    return [...cells.values()];
  }

  async upsertUserLink(d: {
    id: string;
    slackTeamId: string;
    slackUserId: string;
    surface: string;
    label: string;
    organizationId: string;
    organizationName: string;
    instanceId: string;
    instanceName: string;
    actorName: string;
    active: boolean;
    implicitFollowUps: boolean;
  }) {
    let owner = await cell;

    await globalDB.slackUserLink.upsert({
      where: { id: d.id },
      create: { ...d, ownerOid: owner.oid },
      update: {
        surface: d.surface,
        label: d.label,
        organizationName: d.organizationName,
        instanceName: d.instanceName,
        actorName: d.actorName,
        active: d.active,
        implicitFollowUps: d.implicitFollowUps
      }
    });

    if (!d.active) {
      await globalDB.slackUserScope.updateMany({
        where: { slackTeamId: d.slackTeamId, slackUserId: d.slackUserId, linkId: d.id },
        data: { linkId: null }
      });
    }
  }

  async listUserLinks(d: { slackTeamId: string; slackUserId: string }) {
    return await globalDB.slackUserLink.findMany({
      where: { slackTeamId: d.slackTeamId, slackUserId: d.slackUserId, active: true },
      include: { owner: true },
      orderBy: { createdAt: 'asc' }
    });
  }

  async getUserLink(d: { id: string }) {
    return await globalDB.slackUserLink.findUnique({
      where: { id: d.id },
      include: { owner: true }
    });
  }

  async selectUserLink(d: {
    slackTeamId: string;
    slackUserId: string;
    linkId: string | null;
  }) {
    await globalDB.slackUserScope.upsert({
      where: {
        slackTeamId_slackUserId: { slackTeamId: d.slackTeamId, slackUserId: d.slackUserId }
      },
      create: d,
      update: { linkId: d.linkId }
    });
  }

  /**
   * Returns the user's selected link. When nothing is selected and exactly one link exists,
   * that link becomes the selection; with several links the caller has to ask the user.
   */
  async resolveSelectedLink(d: { slackTeamId: string; slackUserId: string }) {
    let scope = await globalDB.slackUserScope.findUnique({
      where: {
        slackTeamId_slackUserId: { slackTeamId: d.slackTeamId, slackUserId: d.slackUserId }
      }
    });

    if (scope?.linkId) {
      let selected = await this.getUserLink({ id: scope.linkId });
      if (selected?.active) return { type: 'selected' as const, link: selected };
    }

    let links = await this.listUserLinks(d);
    if (links.length == 0) return { type: 'none' as const };

    if (links.length == 1) {
      await this.selectUserLink({ ...d, linkId: links[0].id });
      return { type: 'selected' as const, link: links[0] };
    }

    return { type: 'ambiguous' as const, links };
  }

  async getThread(d: { key: string }) {
    return await globalDB.slackAgentThread.findUnique({ where: { key: d.key } });
  }

  async touchThread(d: {
    slackTeamId: string;
    slackChannelId: string;
    slackThreadTs: string;
    followUps: boolean;
  }) {
    let key = getSlackThreadKey(d);
    let now = new Date();
    let followUpsUntil = d.followUps
      ? new Date(now.getTime() + FOLLOW_UP_WINDOW_MS)
      : undefined;

    return await globalDB.slackAgentThread.upsert({
      where: { key },
      create: {
        key,
        slackTeamId: d.slackTeamId,
        slackChannelId: d.slackChannelId,
        slackThreadTs: d.slackThreadTs,
        followUpsUntil: followUpsUntil ?? null,
        lastAgentActivityAt: now
      },
      update: {
        lastAgentActivityAt: now,
        closed: false,
        ...(followUpsUntil ? { followUpsUntil } : {})
      }
    });
  }

  async isThreadEligibleForFollowUps(d: { key: string }) {
    let thread = await this.getThread(d);
    if (!thread || thread.closed || !thread.followUpsUntil) return false;
    return thread.followUpsUntil > new Date();
  }

  async stopFollowingThread(d: { key: string }) {
    await globalDB.slackAgentThread.updateMany({
      where: { key: d.key },
      data: { followUpsUntil: null }
    });
  }

  async closeThread(d: { key: string }) {
    await globalDB.slackAgentThread.updateMany({
      where: { key: d.key },
      data: { followUpsUntil: null, closed: true }
    });
  }

  async claimThreadTitle(d: { key: string }) {
    let result = await globalDB.slackAgentThread.updateMany({
      where: { key: d.key, titleSet: false },
      data: { titleSet: true }
    });

    return result.count > 0;
  }

  async consumeImplicitCheck(d: { key: string; maxPerHour: number }) {
    let now = new Date();
    let windowStart = new Date(now.getTime() - IMPLICIT_WINDOW_MS);

    let reset = await globalDB.slackAgentThread.updateMany({
      where: {
        key: d.key,
        OR: [
          { implicitWindowStartedAt: null },
          { implicitWindowStartedAt: { lt: windowStart } }
        ]
      },
      data: { implicitWindowStartedAt: now, implicitWindowChecks: 1 }
    });
    if (reset.count > 0) return true;

    let consumed = await globalDB.slackAgentThread.updateMany({
      where: { key: d.key, implicitWindowChecks: { lt: d.maxPerHour } },
      data: { implicitWindowChecks: { increment: 1 } }
    });

    return consumed.count > 0;
  }

  /**
   * Records this cell's status for the thread and returns the combined status if it changed
   * and Slack needs to be told. Several cells (and several users per cell) can run in one thread.
   */
  async setCellThreadStatus(d: { key: string; status: SlackSessionStatus }) {
    let owner = await cell;

    let thread = await globalDB.slackAgentThread.findUnique({ where: { key: d.key } });
    if (!thread) return null;

    await globalDB.slackAgentThreadCellStatus.upsert({
      where: { threadKey_ownerOid: { threadKey: d.key, ownerOid: owner.oid } },
      create: { threadKey: d.key, ownerOid: owner.oid, status: d.status },
      update: { status: d.status }
    });

    let statuses = await globalDB.slackAgentThreadCellStatus.findMany({
      where: { threadKey: d.key }
    });

    let combined = statuses.reduce<SlackSessionStatus>((current, row) => {
      let status = row.status as SlackSessionStatus;
      return statusRank[status] > statusRank[current] ? status : current;
    }, 'active');

    if (thread.appliedStatus == combined) return null;

    let updated = await globalDB.slackAgentThread.updateMany({
      where: { key: d.key, appliedStatus: thread.appliedStatus },
      data: { appliedStatus: combined }
    });

    return updated.count > 0 ? combined : null;
  }
}

export let slackGlobalRepository = Service.create(
  'slackGlobalRepository',
  () => new SlackGlobalRepositoryImpl()
).build();
