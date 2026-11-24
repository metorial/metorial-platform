import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';

export let slackSettings = defineSettings('slack', {
  appId: setting(v.optional(v.string()), {
    env: 'SLACK_APP_ID',
    description: 'ID of the Slack app that connects Slack to Metorial'
  }),
  clientId: setting(v.optional(v.string()), {
    env: 'SLACK_CLIENT_ID',
    description: 'OAuth client ID of the Slack app'
  }),
  clientSecret: setting(v.optional(v.string()), {
    env: 'SLACK_CLIENT_SECRET',
    secret: true,
    description: 'OAuth client secret of the Slack app'
  }),
  signingSecret: setting(v.optional(v.string()), {
    env: 'SLACK_SIGNING_SECRET',
    secret: true,
    description: 'Signing secret used to verify requests from Slack'
  }),
  publicUrl: setting(v.optional(v.string()), {
    env: 'SLACK_PUBLIC_URL',
    description:
      'Base URL Slack sends requests and OAuth redirects to. Defaults to the API URL; set it to the global router in multi-region deployments.'
  })
});
