import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAssistantSlackLinksUpdateOutput = {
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

export let mapDashboardInstanceAssistantSlackLinksUpdateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAssistantSlackLinksUpdateOutput>(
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

export type DashboardInstanceAssistantSlackLinksUpdateBody = {
  implicitFollowUps: boolean;
};

export let mapDashboardInstanceAssistantSlackLinksUpdateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAssistantSlackLinksUpdateBody>([
    'implicit_follow_ups'
  ]);
