import { createMapper } from '@metorial/util-resource-mapper/compact';

export type SlackLinksStartOutput = {
  object: 'slack.authorization';
  url: string;
};

export let mapSlackLinksStartOutput =
  /* @__PURE__ */ createMapper<SlackLinksStartOutput>(0);

export type SlackLinksStartBody = { hint?: string | undefined };

export let mapSlackLinksStartBody =
  /* @__PURE__ */ createMapper<SlackLinksStartBody>(0);
