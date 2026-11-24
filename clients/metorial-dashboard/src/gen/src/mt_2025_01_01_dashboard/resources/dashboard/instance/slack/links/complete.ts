import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceSlackLinksCompleteOutput = {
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

export let mapDashboardInstanceSlackLinksCompleteOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceSlackLinksCompleteOutput>(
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

export type DashboardInstanceSlackLinksCompleteBody = {
  code: string;
  state: string;
};

export let mapDashboardInstanceSlackLinksCompleteBody =
  /* @__PURE__ */ createMapper<DashboardInstanceSlackLinksCompleteBody>(0);
