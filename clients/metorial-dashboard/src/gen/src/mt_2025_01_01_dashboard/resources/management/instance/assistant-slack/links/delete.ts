import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantSlackLinksDeleteOutput = {
  object: 'assistant.slack_link';
  id: string;
  status: 'active' | 'revoked';
  slackTeam: { id: string; name: string };
  slackUser: { id: string; name: string | null; email: string | null };
  implicitFollowUps: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastUsedAt: Date | null;
};

export let mapManagementInstanceAssistantSlackLinksDeleteOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantSlackLinksDeleteOutput>(
    [
      'slack_team',
      'slack_user',
      'implicit_follow_ups',
      'created_at',
      'updated_at',
      'last_used_at'
    ],
    1
  );
