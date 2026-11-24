import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AssistantSlackLinksUpdateOutput = {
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

export let mapAssistantSlackLinksUpdateOutput =
  /* @__PURE__ */ mapObject<AssistantSlackLinksUpdateOutput>(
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

export type AssistantSlackLinksUpdateBody = { implicitFollowUps: boolean };

export let mapAssistantSlackLinksUpdateBody =
  /* @__PURE__ */ mapObject<AssistantSlackLinksUpdateBody>([
    'implicit_follow_ups'
  ]);
