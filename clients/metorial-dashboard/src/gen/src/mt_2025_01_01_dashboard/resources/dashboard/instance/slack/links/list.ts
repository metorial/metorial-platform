import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceSlackLinksListOutput = {
  object: 'list';
  items: {
    object: 'slack.link';
    id: string;
    status: 'active' | 'revoked';
    slackTeam: { id: string; name: string };
    slackUser: { id: string; name: string | null; email: string | null };
    assistant: { implicitFollowUps: boolean };
    createdAt: Date;
    updatedAt: Date;
    lastUsedAt: Date | null;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceSlackLinksListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceSlackLinksListOutput>(
    [
      7,
      [
        1,
        [
          'slack_team',
          'slack_user',
          ['assistant', 0, [1, ['implicit_follow_ups']]],
          'created_at',
          'updated_at',
          'last_used_at'
        ]
      ]
    ],
    1
  );
