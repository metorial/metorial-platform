import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantSlackLinksUpdateOutput = {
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

export let mapManagementInstanceAssistantSlackLinksUpdateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantSlackLinksUpdateOutput>(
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

export type ManagementInstanceAssistantSlackLinksUpdateBody = {
  implicitFollowUps: boolean;
};

export let mapManagementInstanceAssistantSlackLinksUpdateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantSlackLinksUpdateBody>([
    'implicit_follow_ups'
  ]);
