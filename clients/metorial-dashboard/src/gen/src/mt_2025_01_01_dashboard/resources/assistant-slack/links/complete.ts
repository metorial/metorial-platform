import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type AssistantSlackLinksCompleteOutput = {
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

export let mapAssistantSlackLinksCompleteOutput =
  /* @__PURE__ */ mapObject<AssistantSlackLinksCompleteOutput>(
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

export type AssistantSlackLinksCompleteBody = { code: string; state: string };

export let mapAssistantSlackLinksCompleteBody =
  /* @__PURE__ */ createMapper<AssistantSlackLinksCompleteBody>(0);
