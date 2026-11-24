import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceSlackStatusGetOutput = {
  object: 'slack.status';
  configured: boolean;
};

export let mapManagementInstanceSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceSlackStatusGetOutput>(0);
