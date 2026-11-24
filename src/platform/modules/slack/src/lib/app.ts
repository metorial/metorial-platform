import { slackRoutePrefix } from './routes';

export let slackBotScopes = [
  'assistant:write',
  'chat:write',
  'im:history',
  'im:read',
  'im:write',
  'app_mentions:read',
  'channels:history',
  'groups:history',
  'mpim:history',
  'users:read',
  'files:read',
  'reactions:write',
  'commands'
];

export let slackOidcScopes = ['openid', 'email', 'profile'];

export let slackBotEvents = [
  'app_home_opened',
  'app_mention',
  'message.im',
  'message.channels',
  'message.groups',
  'message.mpim',
  'agent_session_stopped',
  'agent_session_title_changed',
  'user_change',
  'app_uninstalled',
  'tokens_revoked'
];

export let buildSlackAppManifest = (d: { publicUrl: string; name?: string }) => {
  let base = `${d.publicUrl.replace(/\/+$/, '')}${slackRoutePrefix}`;
  let name = d.name ?? 'Metorial';

  return {
    _metadata: { major_version: 2, minor_version: 1 },
    display_information: {
      name,
      description: 'Work with Metorial from Slack.',
      background_color: '#111111'
    },
    features: {
      app_home: {
        home_tab_enabled: true,
        messages_tab_enabled: true,
        messages_tab_read_only_enabled: false
      },
      agent_view: {
        agent_description:
          'The Metorial Agent answers questions and makes changes in Metorial as you, with the same access you have in the dashboard.',
        suggested_prompts: [
          {
            title: 'What changed?',
            message: 'What changed in my Metorial project this week?'
          },
          { title: 'Find an integration', message: 'Which integrations do we have set up?' }
        ]
      },
      bot_user: { display_name: name, always_online: true },
      slash_commands: [
        {
          command: '/metorial',
          url: `${base}/commands`,
          description: 'Start fresh, switch accounts or connect Slack to Metorial',
          usage_hint: 'new | scope | connect | help',
          should_escape: false
        }
      ]
    },
    oauth_config: {
      redirect_urls: [`${base}/oauth/callback`, `${base}/oidc/callback`],
      scopes: { bot: slackBotScopes }
    },
    settings: {
      event_subscriptions: {
        request_url: `${base}/events`,
        bot_events: slackBotEvents
      },
      interactivity: { is_enabled: true, request_url: `${base}/interactivity` },
      org_deploy_enabled: false,
      socket_mode_enabled: false,
      token_rotation_enabled: false
    }
  };
};
