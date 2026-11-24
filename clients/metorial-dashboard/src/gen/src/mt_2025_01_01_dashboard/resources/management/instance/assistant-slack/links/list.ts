import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantSlackLinksListOutput = {
  object: 'list';
  items: {
    object: 'assistant.slack_link';
    id: string;
    status: 'active' | 'revoked';
    slackTeam: { id: string; name: string };
    slackUser: { id: string; name: string | null; email: string | null };
    implicitFollowUps: boolean;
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

export let mapManagementInstanceAssistantSlackLinksListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAssistantSlackLinksListOutput>(
    [
      7,
      [
        1,
        [
          'slack_team',
          'slack_user',
          'implicit_follow_ups',
          'created_at',
          'updated_at',
          'last_used_at'
        ]
      ]
    ],
    1
  );
