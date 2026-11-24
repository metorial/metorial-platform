import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantSlackStatusGetOutput = {
  object: 'assistant.slack_status';
  configured: boolean;
};

export let mapManagementInstanceAssistantSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAssistantSlackStatusGetOutput>(
    0
  );
