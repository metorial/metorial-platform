import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceSlackStatusGetOutput = {
  object: 'slack.status';
  configured: boolean;
};

export let mapDashboardInstanceSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceSlackStatusGetOutput>(0);
