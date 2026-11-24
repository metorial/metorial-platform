import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { assistantSlackLinkSettingsService } from '@metorial/module-assistant-slack';
import { isSlackConfigured, slackLinkService } from '@metorial/module-slack';
import {
  slackAuthorizationPresenter,
  slackInstallationPresenter,
  slackLinkPresenter,
  slackStatusPresenter
} from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import {
  getSlackScope,
  presentableSlackLink,
  readSlack,
  slackInstanceGroup,
  slackLinkGroup,
  writeSlack
} from './context';

export let dashboardSlackController = Controller.create(
  {
    name: 'Slack',
    description: 'Connect Slack accounts to Metorial'
  },
  {
    getStatus: slackInstanceGroup
      .get(instancePath('slack/status', 'slack.status.get'), {
        name: 'Get Slack status',
        description: 'Check whether Metorial can be connected to Slack.',
        agentAccess: 'deny'
      })
      .use(readSlack)
      .use(requireConsumerTokenForPublishableKey())
      .output(slackStatusPresenter)
      .do(async () => slackStatusPresenter.present({ configured: isSlackConfigured() })),

    listInstallations: slackInstanceGroup
      .get(instancePath('slack/installations', 'slack.installations.list'), {
        name: 'List Slack workspaces',
        description: 'List the Slack workspaces where your organization installed Metorial.',
        agentAccess: 'deny'
      })
      .use(readSlack)
      .use(requireConsumerTokenForPublishableKey())
      .outputList(slackInstallationPresenter)
      .do(async ctx => {
        let installations = await slackLinkService.listAvailableInstallations({
          instance: ctx.instance
        });

        return Paginator.present(
          { items: installations, pagination: { hasNextPage: false, hasPreviousPage: false } },
          installation => slackInstallationPresenter.present({ installation })
        );
      }),

    listLinks: slackInstanceGroup
      .get(instancePath('slack/links', 'slack.links.list'), {
        name: 'List Slack connections',
        description: 'List the Slack accounts you connected to Metorial.',
        agentAccess: 'deny'
      })
      .use(readSlack)
      .use(requireConsumerTokenForPublishableKey())
      .outputList(slackLinkPresenter)
      .do(async ctx => {
        let links = await slackLinkService.listLinks(getSlackScope(ctx));
        let items = await Promise.all(links.map(presentableSlackLink));

        return Paginator.present(
          { items, pagination: { hasNextPage: false, hasPreviousPage: false } },
          item => slackLinkPresenter.present(item)
        );
      }),

    startLink: slackInstanceGroup
      .post(instancePath('slack/links/start', 'slack.links.start'), {
        name: 'Start Slack connection',
        description:
          'Start connecting a Slack account. Send the user to the returned URL to sign in with Slack.',
        agentAccess: 'deny'
      })
      .use(writeSlack)
      .use(requireConsumerTokenForPublishableKey())
      .body(
        'default',
        v.object({
          hint: v.optional(
            v.string({
              description:
                'The connection hint from a Slack connect link, which ties the connection to the Slack account that asked for it'
            })
          )
        })
      )
      .output(slackAuthorizationPresenter)
      .do(async ctx => {
        let { url } = await slackLinkService.startLink({
          ...getSlackScope(ctx),
          hint: ctx.body.hint
        });

        return slackAuthorizationPresenter.present({ url });
      }),

    completeLink: slackInstanceGroup
      .post(instancePath('slack/links/complete', 'slack.links.complete'), {
        name: 'Complete Slack connection',
        description: 'Finish connecting a Slack account after the user signed in with Slack.',
        agentAccess: 'deny'
      })
      .use(writeSlack)
      .use(requireConsumerTokenForPublishableKey())
      .body(
        'default',
        v.object({
          code: v.string({ description: 'The authorization code Slack returned' }),
          state: v.string({ description: 'The state Slack returned' })
        })
      )
      .output(slackLinkPresenter)
      .do(async ctx => {
        let link = await slackLinkService.completeLink({
          ...getSlackScope(ctx),
          auditScope: ctx.auditScope,
          code: ctx.body.code,
          state: ctx.body.state
        });

        return slackLinkPresenter.present(await presentableSlackLink(link));
      }),

    updateLink: slackLinkGroup
      .patch(instancePath('slack/links/:slackLinkId', 'slack.links.update'), {
        name: 'Update Slack connection',
        description: 'Update how Metorial behaves for a connected Slack account.',
        agentAccess: 'deny'
      })
      .use(writeSlack)
      .use(requireConsumerTokenForPublishableKey())
      .body(
        'default',
        v.object({
          assistant: v.object(
            {
              implicit_follow_ups: v.boolean({
                description:
                  'Whether the Metorial assistant may answer follow-up messages in a Slack thread without being mentioned again'
              })
            },
            { description: 'Settings for the Metorial assistant in Slack' }
          )
        })
      )
      .output(slackLinkPresenter)
      .do(async ctx => {
        let assistantSettings = await assistantSlackLinkSettingsService.setImplicitFollowUps({
          link: ctx.slackLink,
          enabled: ctx.body.assistant.implicit_follow_ups
        });

        return slackLinkPresenter.present({ link: ctx.slackLink, assistantSettings });
      }),

    deleteLink: slackLinkGroup
      .delete(instancePath('slack/links/:slackLinkId', 'slack.links.delete'), {
        name: 'Disconnect Slack account',
        description: 'Disconnect a Slack account from Metorial.',
        agentAccess: 'deny'
      })
      .use(writeSlack)
      .use(requireConsumerTokenForPublishableKey())
      .output(slackLinkPresenter)
      .do(async ctx => {
        let link = await slackLinkService.revoke({
          link: ctx.slackLink,
          auditScope: ctx.auditScope
        });

        return slackLinkPresenter.present(await presentableSlackLink(link));
      })
  }
);
