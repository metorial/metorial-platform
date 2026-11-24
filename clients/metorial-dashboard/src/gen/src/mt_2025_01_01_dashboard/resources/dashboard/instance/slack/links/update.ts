import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceSlackLinksUpdateOutput = {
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

export let mapDashboardInstanceSlackLinksUpdateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceSlackLinksUpdateOutput>(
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

export type DashboardInstanceSlackLinksUpdateBody = {
  assistant: { implicitFollowUps: boolean };
};

export let mapDashboardInstanceSlackLinksUpdateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceSlackLinksUpdateBody>([
    ['assistant', 0, [1, ['implicit_follow_ups']]]
  ]);
