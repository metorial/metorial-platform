import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsSlackStatusGetOutput = {
  object: 'slack.status';
  configured: boolean;
};

export let mapDashboardOrganizationsSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<DashboardOrganizationsSlackStatusGetOutput>(0);
