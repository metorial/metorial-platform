import { mapObject } from '@metorial/util-resource-mapper/compact';

export type SlackLinksUpdateOutput = {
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

export let mapSlackLinksUpdateOutput =
  /* @__PURE__ */ mapObject<SlackLinksUpdateOutput>(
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

export type SlackLinksUpdateBody = {
  assistant: { implicitFollowUps: boolean };
};

export let mapSlackLinksUpdateBody =
  /* @__PURE__ */ mapObject<SlackLinksUpdateBody>([
    ['assistant', 0, [1, ['implicit_follow_ups']]]
  ]);
