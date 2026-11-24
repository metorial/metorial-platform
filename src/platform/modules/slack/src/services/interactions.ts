import { Service } from '@lowerdeck/service';
import { slackGlobalRepository } from '@metorial/multi-region';
import { getTeamClient } from '../internal/installations';
import { getLocalLink } from '../internal/links';
import {
  decodeActionValue,
  getActionKey,
  slackActionIds,
  type SlackActionValue
} from '../lib/actions';
import { resolvedBlocks } from '../lib/blocks';
import { getServiceErrorMessage } from '../lib/errors';
import { findInteractionFeature, getSlackFeatures } from '../lib/features';
import { respondToSlack } from '../lib/respond';
import type { SlackInteractionAction, SlackInteractionPayload } from '../lib/types';
import { slackHomeService } from './home';
import { slackLinkService } from './link';

let genericActionKeys = new Set<string>([
  slackActionIds.selectLink,
  slackActionIds.disconnectLink,
  slackActionIds.answerEarlier
]);

let isGenericAction = (action: SlackInteractionAction) =>
  genericActionKeys.has(getActionKey(action.action_id));

class SlackInteractionServiceImpl {
  async handleImmediately(d: { payload: SlackInteractionPayload }) {
    let { payload } = d;

    if (payload.type == 'block_actions' && payload.actions?.some(isGenericAction)) {
      return { enqueue: true };
    }

    let feature = findInteractionFeature(payload);
    if (!feature?.handleInteractionImmediately) return { enqueue: true };

    return await feature.handleInteractionImmediately({ payload });
  }

  async handle(d: { payload: SlackInteractionPayload }) {
    let { payload } = d;

    if (payload.type != 'block_actions') {
      let feature = findInteractionFeature(payload);
      if (feature) await feature.handleInteraction({ payload });
      return;
    }

    let actions = payload.actions ?? [];

    for (let action of actions.filter(isGenericAction)) {
      try {
        await this.handleAction(payload, action);
      } catch (error) {
        let message = getServiceErrorMessage(error);
        if (!message) throw error;
        await respondToSlack(payload.response_url, { text: message });
      }
    }

    if (actions.some(action => !isGenericAction(action))) {
      let feature = findInteractionFeature(payload);
      if (feature) await feature.handleInteraction({ payload });
    }
  }

  private async handleAction(
    payload: SlackInteractionPayload,
    action: SlackInteractionAction
  ) {
    let value = decodeActionValue(action.value);

    switch (getActionKey(action.action_id)) {
      case slackActionIds.selectLink:
        return await this.handleSelectLink(payload, value);

      case slackActionIds.disconnectLink:
        return await this.handleDisconnectLink(payload, value);

      case slackActionIds.answerEarlier:
        if (value?.r) await this.replay(payload, value.r);
        return;
    }
  }

  private async tell(payload: SlackInteractionPayload, text: string) {
    if (await respondToSlack(payload.response_url, { text })) return;

    let team = await getTeamClient({ slackTeamId: payload.team.id });
    await team?.client.chat.postMessage({ channel: payload.user.id, text });
  }

  private async handleSelectLink(
    payload: SlackInteractionPayload,
    value: SlackActionValue | null
  ) {
    if (!value?.l) return;

    let link = await slackGlobalRepository.getUserLink({ id: value.l });
    if (
      !link?.active ||
      link.slackTeamId != payload.team.id ||
      link.slackUserId != payload.user.id
    ) {
      await this.tell(payload, 'That account is no longer connected.');
      return;
    }

    await slackGlobalRepository.selectUserLink({
      slackTeamId: link.slackTeamId,
      slackUserId: link.slackUserId,
      linkId: link.id
    });

    let text = `I'll act as *${link.label}* from now on.`;
    if (payload.container?.type == 'view') {
      await slackHomeService.publish({
        slackTeamId: payload.team.id,
        slackUserId: payload.user.id
      });
    } else {
      await respondToSlack(payload.response_url, {
        text,
        blocks: resolvedBlocks(text),
        replaceOriginal: true
      });
    }

    if (value.r) await this.replay(payload, value.r);
  }

  private async handleDisconnectLink(
    payload: SlackInteractionPayload,
    value: SlackActionValue | null
  ) {
    if (!value?.l) return;

    let link = await getLocalLink({ linkId: value.l });
    if (!link || link.slackTeamId != payload.team.id || link.slackUserId != payload.user.id)
      return;

    await slackLinkService.revoke({ link, reason: 'disconnected_in_slack' });
  }

  private async replay(payload: SlackInteractionPayload, replay: string) {
    for (let feature of getSlackFeatures()) {
      let replayed = await feature.replay?.({
        slackTeamId: payload.team.id,
        slackUserId: payload.user.id,
        replay
      });
      if (replayed) return;
    }

    await this.tell(
      payload,
      "I couldn't find that message anymore. Send it again and I'll answer."
    );
  }
}

export let slackInteractionService = Service.create(
  'slackInteractionService',
  () => new SlackInteractionServiceImpl()
).build();
