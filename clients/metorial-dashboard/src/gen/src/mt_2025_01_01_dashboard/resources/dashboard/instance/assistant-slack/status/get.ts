import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAssistantSlackStatusGetOutput = {
  object: 'assistant.slack_status';
  configured: boolean;
};

export let mapDashboardInstanceAssistantSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAssistantSlackStatusGetOutput>(
    0
  );
