// Generated from the organization config declarations by `bun run generate:config-types`.
// Do not edit by hand.

export interface OrganizationConfigs {
  'skills.pinned': { instances: Record<string, Array<string>> };
  slack: {
    assistant: {
      access: 'disabled' | 'direct_messages' | 'everywhere';
      followUpsWithoutMention: boolean;
      requireMatchingEmail: boolean;
    };
  };
}

export type OrganizationConfigKey = keyof OrganizationConfigs;

export let organizationConfigDefaults: OrganizationConfigs = {
  'skills.pinned': { instances: {} },
  slack: {
    assistant: {
      access: 'direct_messages',
      followUpsWithoutMention: true,
      requireMatchingEmail: true
    }
  }
};
