import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceSlackLinksCompleteOutput = {
  object: 'slack.link';
  id: string;
  status: 'active' | 'revoked';
  slackTeam: { id: string; name: string };
  slackUser: { id: string; name: string | null; email: string | null };
  assistant: { implicitFollowUps: boolean };
  createdAt: Date;
  updatedAt: Date;
  lastUsedAt: Date | null;
};

export let mapManagementInstanceSlackLinksCompleteOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceSlackLinksCompleteOutput>(
    [
      'slack_team',
      'slack_user',
      ['assistant', 0, [1, ['implicit_follow_ups']]],
      'created_at',
      'updated_at',
      'last_used_at'
    ],
    1
  );

export type ManagementInstanceSlackLinksCompleteBody = {
  code: string;
  state: string;
};

export let mapManagementInstanceSlackLinksCompleteBody =
  /* @__PURE__ */ createMapper<ManagementInstanceSlackLinksCompleteBody>(0);
