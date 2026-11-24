import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAssistantSlackLinksStartOutput = {
  object: 'assistant.slack_authorization';
  url: string;
};

export let mapDashboardInstanceAssistantSlackLinksStartOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAssistantSlackLinksStartOutput>(
    0
  );

export type DashboardInstanceAssistantSlackLinksStartBody = {
  hint?: string | undefined;
};

export let mapDashboardInstanceAssistantSlackLinksStartBody =
  /* @__PURE__ */ createMapper<DashboardInstanceAssistantSlackLinksStartBody>(
    0
  );
