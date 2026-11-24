import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantSlackLinksCompleteOutput = {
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

export let mapManagementInstanceAssistantSlackLinksCompleteOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAssistantSlackLinksCompleteOutput>(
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

export type ManagementInstanceAssistantSlackLinksCompleteBody = {
  code: string;
  state: string;
};

export let mapManagementInstanceAssistantSlackLinksCompleteBody =
  /* @__PURE__ */ createMapper<ManagementInstanceAssistantSlackLinksCompleteBody>(
    0
  );
