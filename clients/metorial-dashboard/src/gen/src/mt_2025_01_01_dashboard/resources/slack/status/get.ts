import { createMapper } from '@metorial/util-resource-mapper/compact';

export type SlackStatusGetOutput = {
  object: 'slack.status';
  configured: boolean;
};

export let mapSlackStatusGetOutput =
  /* @__PURE__ */ createMapper<SlackStatusGetOutput>(0);
