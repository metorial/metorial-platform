import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceSlackLinksStartOutput = {
  object: 'slack.authorization';
  url: string;
};

export let mapDashboardInstanceSlackLinksStartOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceSlackLinksStartOutput>(0);

export type DashboardInstanceSlackLinksStartBody = {
  hint?: string | undefined;
};

export let mapDashboardInstanceSlackLinksStartBody =
  /* @__PURE__ */ createMapper<DashboardInstanceSlackLinksStartBody>(0);
