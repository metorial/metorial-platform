import { v } from '@lowerdeck/validation';
import { declareOrganizationConfig } from './config';

export let slackConfig = declareOrganizationConfig({
  identifier: 'slack',
  name: 'Slack',
  ownership: 'organization',
  schema: v.object({
    assistant: v.object({
      access: v.enumOf(['disabled', 'direct_messages', 'everywhere']),
      followUpsWithoutMention: v.boolean(),
      requireMatchingEmail: v.boolean()
    })
  }),
  default: {
    assistant: {
      access: 'direct_messages',
      followUpsWithoutMention: true,
      requireMatchingEmail: true
    }
  }
});
