import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import {
  slackAuthorizationType,
  slackInstallationType,
  slackLinkType,
  slackStatusType
} from '../../types';

let slackTeamSchema = v.object(
  {
    id: v.string({ description: 'The Slack workspace ID', examples: ['T012AB3C4'] }),
    name: v.string({ description: 'The Slack workspace name' })
  },
  { description: 'The Slack workspace' }
);

export let v1SlackStatusPresenter = Presenter.create(slackStatusType)
  .presenter(async ({ configured }) => ({
    object: 'slack.status' as const,
    configured
  }))
  .schema(
    v.object({
      object: v.literal('slack.status'),
      configured: v.boolean({
        description: 'Whether this Metorial deployment has a Slack app configured'
      })
    })
  )
  .build();

export let v1SlackAuthorizationPresenter = Presenter.create(
  slackAuthorizationType
)
  .presenter(async ({ url }) => ({
    object: 'slack.authorization' as const,
    url
  }))
  .schema(
    v.object({
      object: v.literal('slack.authorization'),
      url: v.string({
        description: 'The Slack URL to send the user to. It expires after 10 minutes.'
      })
    })
  )
  .build();

export let v1SlackInstallationPresenter = Presenter.create(
  slackInstallationType
)
  .presenter(async ({ installation }) => ({
    object: 'slack.installation' as const,
    id: installation.id,
    status: installation.status,
    slack_team: {
      id: installation.slackTeamId,
      name: installation.slackTeamName
    },
    installed_by: installation.installedByMember
      ? {
          member_id: installation.installedByMember.id,
          name: installation.installedByMember.actor.name
        }
      : null,
    created_at: installation.createdAt,
    updated_at: installation.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('slack.installation'),
      id: v.string({
        description: 'The unique identifier of the Slack installation',
        examples: ['slkins_0mj0ewhamOXpOxAedZQ4eA']
      }),
      status: v.enumOf(['active', 'disconnected', 'uninstalled', 'revoked'], {
        description:
          'Whether Metorial is installed (active), was disconnected from Metorial (disconnected), was removed in Slack (uninstalled), or lost its Slack token (revoked)'
      }),
      slack_team: slackTeamSchema,
      installed_by: v.nullable(
        v.object(
          {
            member_id: v.string({ description: 'The organization member ID' }),
            name: v.string({ description: 'The name of the organization member' })
          },
          { description: 'The organization member who installed Metorial' }
        )
      ),
      created_at: v.date({ description: 'The time the Slack installation was created' }),
      updated_at: v.date({ description: 'The time the Slack installation was last updated' })
    })
  )
  .build();

export let v1SlackLinkPresenter = Presenter.create(slackLinkType)
  .presenter(async ({ link, assistantSettings }) => ({
    object: 'slack.link' as const,
    id: link.id,
    status: link.status,
    slack_team: {
      id: link.installation.slackTeamId,
      name: link.installation.slackTeamName
    },
    slack_user: {
      id: link.slackUserId,
      name: link.slackUserName,
      email: link.slackEmail
    },
    assistant: {
      implicit_follow_ups: assistantSettings.implicitFollowUps
    },
    created_at: link.createdAt,
    updated_at: link.updatedAt,
    last_used_at: link.lastUsedAt
  }))
  .schema(
    v.object({
      object: v.literal('slack.link'),
      id: v.string({
        description: 'The unique identifier of the Slack connection',
        examples: ['slklink_0mj0ewhamOXpOxAedZQ4eA']
      }),
      status: v.enumOf(['active', 'revoked'], {
        description:
          'Whether the Slack connection can be used (active) or was removed (revoked)'
      }),
      slack_team: slackTeamSchema,
      slack_user: v.object(
        {
          id: v.string({ description: 'The Slack user ID', examples: ['U012AB3CD'] }),
          name: v.nullable(v.string({ description: 'The Slack display name' })),
          email: v.nullable(
            v.string({ description: 'The email address of the Slack account' })
          )
        },
        { description: 'The connected Slack account' }
      ),
      assistant: v.object(
        {
          implicit_follow_ups: v.boolean({
            description:
              'Whether the Metorial assistant may answer follow-up messages in a Slack thread without being mentioned again'
          })
        },
        { description: 'Settings for the Metorial assistant in Slack' }
      ),
      created_at: v.date({ description: 'The time the Slack connection was created' }),
      updated_at: v.date({ description: 'The time the Slack connection was last updated' }),
      last_used_at: v.nullable(
        v.date({
          description: 'The time Metorial last acted through this Slack connection'
        })
      )
    })
  )
  .build();
