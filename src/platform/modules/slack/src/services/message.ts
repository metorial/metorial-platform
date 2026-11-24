import { Service } from '@lowerdeck/service';
import { db, type ResourceActor, type Instance } from '@metorial/db';
import type { SlackBlock } from '../lib/blocks';
import { getInstallationClient } from '../internal/installations';
import { slackLinkInclude } from '../internal/links';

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
        instanceOid: d.instance.oid,
        resourceActorOid: d.actor.oid,
        status: 'active',
        installation: { status: 'active' }
      },
      include: slackLinkInclude,
      orderBy: [{ lastUsedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }]
    });
    if (!link) return { sent: false };

    try {
      let client = await getInstallationClient(link.installation);

      await client.chat.postMessage({
        channel: link.slackUserId,
        text: d.text ?? '',
        ...(d.blocks?.length ? { blocks: d.blocks as any } : {})
      });
    } catch (error) {
      console.warn('[slack] failed to send direct message', error);
      return { sent: false };
    }

    return { sent: true };
  }
}

export let slackMessageService = Service.create(
  'slackMessageService',
  () => new SlackMessageServiceImpl()
).build();
