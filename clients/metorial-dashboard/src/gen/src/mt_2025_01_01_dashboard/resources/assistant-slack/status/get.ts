import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AssistantSlackStatusGetOutput = {
  object: 'assistant.slack_status';
  configured: boolean;
};

export let mapAssistantSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<AssistantSlackStatusGetOutput>(0);
