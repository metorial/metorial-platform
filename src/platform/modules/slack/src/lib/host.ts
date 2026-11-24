import type { Organization, Portal } from '@metorial/db';

export type SlackOrganizationConfig = {
  assistant: {
    access: 'disabled' | 'direct_messages' | 'everywhere';
    followUpsWithoutMention: boolean;
    requireMatchingEmail: boolean;
  };
};

export type SlackHost = {
  getOrganizationConfig: (
    organization: Pick<Organization, 'oid' | 'id'>
  ) => Promise<SlackOrganizationConfig>;
  getPortalPageUrl: (d: { portal: Portal; path: string }) => Promise<string>;
};

let host: SlackHost | null = null;

export let registerSlackHost = (next: SlackHost) => {
  host = next;
};

export let getSlackHost = () => {
  if (!host) throw new Error('Slack host is not registered');
  return host;
};
