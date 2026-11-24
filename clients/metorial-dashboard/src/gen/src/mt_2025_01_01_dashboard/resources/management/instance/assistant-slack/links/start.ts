import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAssistantSlackLinksStartOutput = {
  object: 'assistant.slack_authorization';
  url: string;
};

export let mapManagementInstanceAssistantSlackLinksStartOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAssistantSlackLinksStartOutput>(
    0
  );

export type ManagementInstanceAssistantSlackLinksStartBody = {
  hint?: string | undefined;
};

export let mapManagementInstanceAssistantSlackLinksStartBody =
  /* @__PURE__ */ createMapper<ManagementInstanceAssistantSlackLinksStartBody>(
    0
  );
