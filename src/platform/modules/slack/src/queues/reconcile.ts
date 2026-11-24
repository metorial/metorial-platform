import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { syncInstallationToGlobal } from '../internal/installations';
import {
  slackLinkInclude,
  syncLinkToGlobal,
  type SlackLinkWithRelations
} from '../internal/links';

let BATCH_SIZE = 200;

export let reconcileSlackGlobalCron = createCron(
  {
    name: 'slack/global/reconcile',
    cron: '17 * * * *',
    spread: true,
    startupJitterMs: 60_000
  },
  async () => {
    let cursor: bigint | undefined;

    while (true) {
      let installations = await db.slackInstallation.findMany({
        where: cursor ? { oid: { gt: cursor } } : {},
        include: { organization: true },
        orderBy: { oid: 'asc' },
        take: BATCH_SIZE
      });
      if (!installations.length) break;

      for (let installation of installations) await syncInstallationToGlobal(installation);
      cursor = installations.at(-1)!.oid;
    }

    cursor = undefined;
    while (true) {
      let links: SlackLinkWithRelations[] = await db.slackLink.findMany({
        where: cursor ? { oid: { gt: cursor } } : {},
        include: slackLinkInclude,
        orderBy: { oid: 'asc' },
        take: BATCH_SIZE
      });
      if (!links.length) break;

      for (let link of links) await syncLinkToGlobal(link);
      cursor = links.at(-1)!.oid;
    }
  }
);
