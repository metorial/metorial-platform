import { assistantSlackLinkSettingsService } from '@metorial/module-assistant-slack';
import { slackLinkService, type SlackLinkWithRelations } from '@metorial/module-slack';
import { getActorScope, type ActorScopeContext } from '../../../lib/actorScope';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instanceGroup } from '../../../middleware/instanceGroup';

export let readSlack = checkAccess({
  possibleScopes: [
    'instance.assistant.conversation:read',
    'consumer#instance.assistant.conversation:read'
  ]
});

export let writeSlack = checkAccess({
  possibleScopes: [
    'instance.assistant.conversation:write',
    'consumer#instance.assistant.conversation:write'
  ]
});

export let getSlackScope = (ctx: ActorScopeContext) =>
  getActorScope(ctx, {
    owner: 'Slack connections can only be accessed by their owner',
    context: 'Slack actor context is required',
    endpoints: 'Slack endpoints'
  });

export let presentableSlackLink = async (link: SlackLinkWithRelations) => ({
  link,
  assistantSettings: await assistantSlackLinkSettingsService.get({ link })
});

export let slackInstanceGroup = instanceGroup;

export let slackLinkGroup = slackInstanceGroup.use(async ctx => {
  let { instance, actor } = getSlackScope(ctx);

  let slackLink = await slackLinkService.getLink({
    instance,
    actor,
    linkId: requireParam(ctx.params, 'slackLinkId')
  });

  return { slackLink };
});
