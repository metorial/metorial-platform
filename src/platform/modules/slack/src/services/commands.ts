import { Service } from '@lowerdeck/service';
import { slackGlobalRepository } from '@metorial/multi-region';
import { getConnectUrl } from '../internal/notices';
import { connectPromptBlocks, linkPickerBlocks, resolvedBlocks } from '../lib/blocks';
import { getSlackFeatures } from '../lib/features';
import { respondToSlack } from '../lib/respond';
import type { SlackCommandPayload } from '../lib/types';
import { slackHomeService } from './home';

let getHelpText = () =>
  [
    '*Metorial commands*',
    '`/metorial scope` choose which Metorial account I act as',
    '`/metorial scope <name>` switch to the account that matches the name',
    '`/metorial connect` connect another Metorial account',
    ...getSlackFeatures().flatMap(feature => (feature.commands ?? []).map(c => c.help))
  ].join('\n');

class SlackCommandServiceImpl {
  async handle(d: { payload: SlackCommandPayload }) {
    let { payload } = d;
    let [subcommand = '', ...rest] = payload.text.trim().split(/\s+/);
    let argument = rest.join(' ').trim();

    let name = subcommand.toLowerCase();

    switch (name) {
      case 'scope':
      case 'switch':
      case 'account':
        return await this.handleScope(payload, argument);

      case 'connect': {
        let url = await getConnectUrl({ teamId: payload.team_id, userId: payload.user_id });
        let text = 'Connect a Metorial account to use Metorial in Slack.';
        return await respondToSlack(payload.response_url, {
          text,
          blocks: connectPromptBlocks({ url, text })
        });
      }

      default: {
        let command = getSlackFeatures()
          .flatMap(feature => feature.commands ?? [])
          .find(command => command.names.includes(name));
        if (command) return await command.handle({ payload, argument });

        return await this.reply(payload, getHelpText());
      }
    }
  }

  private async reply(payload: SlackCommandPayload, text: string) {
    await respondToSlack(payload.response_url, { text, blocks: resolvedBlocks(text) });
  }

  private async handleScope(payload: SlackCommandPayload, argument: string) {
    let user = { slackTeamId: payload.team_id, slackUserId: payload.user_id };
    let links = await slackGlobalRepository.listUserLinks(user);
    let connectUrl = await getConnectUrl({ teamId: payload.team_id, userId: payload.user_id });

    if (!links.length) {
      let text = "You haven't connected a Metorial account yet.";
      return await respondToSlack(payload.response_url, {
        text,
        blocks: connectPromptBlocks({ url: connectUrl, text })
      });
    }

    if (argument) {
      let words = argument.toLowerCase().split(/\s+/);
      let matches = links.filter(link =>
        words.every(word => link.label.toLowerCase().includes(word))
      );

      if (matches.length == 1) {
        let [match] = matches;
        await slackGlobalRepository.selectUserLink({ ...user, linkId: match!.id });
        await slackHomeService.publish(user).catch(() => {});
        return await this.reply(payload, `I'll act as *${match!.label}* from now on.`);
      }

      if (matches.length) links = matches;
    }

    let selection = await slackGlobalRepository.resolveSelectedLink(user);
    let selectedId = selection.type == 'selected' ? selection.link.id : null;

    await respondToSlack(payload.response_url, {
      text: 'Choose which Metorial account I act as.',
      blocks: linkPickerBlocks({
        links: links.map(link => ({
          id: link.id,
          cell: link.owner.identifier,
          label: link.label,
          selected: link.id == selectedId
        })),
        connectUrl
      })
    });
  }
}

export let slackCommandService = Service.create(
  'slackCommandService',
  () => new SlackCommandServiceImpl()
).build();
