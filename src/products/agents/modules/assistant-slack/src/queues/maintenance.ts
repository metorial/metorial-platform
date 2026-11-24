import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { getInstallationClient } from '@metorial/module-slack';
import { removeWorkingReaction } from '../internal/reactions';

let STALE_REACTION_MS = 2 * 60 * 60 * 1000;
let BATCH_SIZE = 200;

export let sweepSlackReactionsCron = createCron(
  {
    name: 'pas/slack/reactions/sweep',
    cron: '*/10 * * * *',
    startupJitterMs: 30_000
  },
  async () => {
    let staleBefore = new Date(Date.now() - STALE_REACTION_MS);

    let messages = await db.productAssistantSlackMessage.findMany({
      where: {
        reactionAddedAt: { not: null },
        OR: [
          { status: { in: ['completed', 'failed', 'cancelled', 'waiting'] } },
          { reactionAddedAt: { lt: staleBefore } }
        ]
      },
      include: {
        slackConversation: { include: { link: { include: { installation: true } } } }
      },
      take: BATCH_SIZE
    });

    for (let message of messages) {
      let installation = message.slackConversation.link.installation;
      if (installation.status != 'active') {
        await db.productAssistantSlackMessage.update({
          where: { oid: message.oid },
          data: { reactionAddedAt: null }
        });
        continue;
      }

      try {
        await removeWorkingReaction({
          client: await getInstallationClient(installation),
          slackMessage: message
        });
      } catch (error) {
        console.warn('[assistant-slack] failed to sweep a reaction', error);
      }
    }
  }
);
