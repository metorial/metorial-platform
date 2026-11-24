import { Service } from '@lowerdeck/service';
import { db } from '@metorial/db';
import { revokeLink, slackLinkInclude } from '../internal/links';
import { findEventFeature } from '../lib/features';
import type { SlackEventEnvelope } from '../lib/types';
import { slackHomeService } from './home';
import { slackInstallationService } from './installation';

class SlackEventServiceImpl {
  async handleEvent(d: { envelope: SlackEventEnvelope }) {
    let { envelope } = d;
    let event = envelope.event;

    switch (event.type) {
      case 'app_home_opened':
        if (event.tab && event.tab != 'home') return;
        return await slackHomeService.publish({
          slackTeamId: envelope.team_id,
          slackUserId: event.user
        });

      case 'user_change':
        if (event.user.deleted) {
          await this.revokeSlackUser({
            slackTeamId: event.user.team_id ?? envelope.team_id,
            slackUserId: event.user.id
          });
        }
        return;

      case 'app_uninstalled':
        return await slackInstallationService.markTeamInactive({
          slackTeamId: envelope.team_id,
          reason: 'uninstalled'
        });

      case 'tokens_revoked':
        if (event.tokens.bot?.length) {
          await slackInstallationService.markTeamInactive({
            slackTeamId: envelope.team_id,
            reason: 'revoked'
          });
        }
        return;
    }

    let feature = findEventFeature(envelope);
    if (feature) await feature.handleEvent({ envelope });
  }

  async revokeSlackUser(d: { slackTeamId: string; slackUserId: string }) {
    let links = await db.slackLink.findMany({
      where: { slackTeamId: d.slackTeamId, slackUserId: d.slackUserId, status: 'active' },
      include: slackLinkInclude
    });

    for (let link of links) await revokeLink({ link, reason: 'slack_user_deactivated' });
  }
}

export let slackEventService = Service.create(
  'slackEventService',
  () => new SlackEventServiceImpl()
).build();
