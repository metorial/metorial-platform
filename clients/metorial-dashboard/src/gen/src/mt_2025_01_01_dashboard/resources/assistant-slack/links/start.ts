import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AssistantSlackLinksStartOutput = {
  object: 'assistant.slack_authorization';
  url: string;
};

export let mapAssistantSlackLinksStartOutput =
  /* @__PURE__ */ createMapper<AssistantSlackLinksStartOutput>(0);

export type AssistantSlackLinksStartBody = { hint?: string | undefined };

export let mapAssistantSlackLinksStartBody =
  /* @__PURE__ */ createMapper<AssistantSlackLinksStartBody>(0);
