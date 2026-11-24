import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceSlackLinksStartOutput = {
  object: 'slack.authorization';
  url: string;
};

export let mapManagementInstanceSlackLinksStartOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceSlackLinksStartOutput>(0);

export type ManagementInstanceSlackLinksStartBody = {
  hint?: string | undefined;
};

export let mapManagementInstanceSlackLinksStartBody =
  /* @__PURE__ */ createMapper<ManagementInstanceSlackLinksStartBody>(0);
