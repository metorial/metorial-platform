import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsAssistantSlackStatusGetOutput = {
  object: 'assistant.slack_status';
  configured: boolean;
};

export let mapDashboardOrganizationsAssistantSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<DashboardOrganizationsAssistantSlackStatusGetOutput>(
    0
  );
