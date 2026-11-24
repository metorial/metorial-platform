import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceSlackLinksUpdateOutput = {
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

export let mapManagementInstanceSlackLinksUpdateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceSlackLinksUpdateOutput>(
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

export type ManagementInstanceSlackLinksUpdateBody = {
  assistant: { implicitFollowUps: boolean };
};

export let mapManagementInstanceSlackLinksUpdateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceSlackLinksUpdateBody>([
    ['assistant', 0, [1, ['implicit_follow_ups']]]
  ]);
