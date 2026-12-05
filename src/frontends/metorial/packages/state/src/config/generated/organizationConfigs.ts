// Generated from the organization config declarations by `bun run generate:config-types`.
// Do not edit by hand.

export interface OrganizationConfigs {
  'navigation.global': {
    order: Array<string>;
    pinned: Record<string, boolean>;
    defaults?: string;
  };
  'skills.pinned': { instances: Record<string, Array<string>> };
}

export type OrganizationConfigKey = keyof OrganizationConfigs;

export let organizationConfigDefaults: OrganizationConfigs = {
  'navigation.global': { order: [], pinned: {} },
  'skills.pinned': { instances: {} }
};
